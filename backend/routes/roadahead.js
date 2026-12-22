import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Hazard, { HAZARD_TYPES, HAZARD_SEVERITIES, HAZARD_TTL_MINUTES } from '../models/Hazard.js';
import User from '../models/User.js';
import Vehicle from '../models/Vehicle.js';
import authMiddleware from '../middleware/auth.js';
import {
  evaluateHazardMatch,
  haversineDistanceKm,
  buildHazardAdvisory
} from '../utils/hazardMatcher.js';

const DEFAULT_ALERT_RANGE_KM = 5;
const DUPLICATE_RADIUS_KM = 0.5;
const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;
const REPORT_COOLDOWN_MS = 5000; // Basic rate limit per user

// In-memory active driver location store (NOT persisted on every tick, never exposed to other users)
const activeVehicles = new Map(); // userId -> { userId, vehicleId, latitude, longitude, heading, speed, updatedAt }
const deliveredAlerts = new Map(); // userId -> Set<hazardId>
const lastReportAt = new Map();    // userId -> timestamp ms

// Completely separate in-memory store for SIMULATED vehicles (never mixed with real drivers)
const simActiveVehicles = new Map(); // sessionId -> Map<simVehicleId, { userId, simVehicleId, simulationSessionId, latitude, longitude, heading, speed, updatedAt }>
const simDeliveredAlerts = new Map(); // `${sessionId}:${simVehicleId}` -> Set<hazardId>

const SIM_SESSION_REGEX = /^SIM3D_[A-Z0-9_-]{3,40}$/i;
const isValidSimSessionId = (id) => typeof id === 'string' && SIM_SESSION_REGEX.test(id.trim());

let ioRef = null;
let expiryTimer = null;

/** Strip reporter personal details before sending hazard payloads to other clients */
function sanitizeHazard(hazard, viewerUserId = null) {
  const obj = hazard.toObject ? hazard.toObject() : hazard;
  return {
    id: String(obj._id || obj.id),
    type: obj.type,
    latitude: obj.latitude,
    longitude: obj.longitude,
    heading: obj.heading ?? null,
    severity: obj.severity,
    description: obj.description || '',
    status: obj.status,
    confidence: obj.confidence || 1,
    createdAt: obj.createdAt,
    expiresAt: obj.expiresAt,
    isOwner: viewerUserId ? String(obj.reportedBy) === String(viewerUserId) : false
  };
}

function isValidCoord(lat, lng) {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function normalizeHeading(h) {
  if (h === null || h === undefined || h === '') return null;
  const n = Number(h);
  if (!Number.isFinite(n) || n < 0 || n > 360) return null;
  return n % 360;
}

function wasAlertDelivered(userId, hazardId) {
  const set = deliveredAlerts.get(String(userId));
  return Boolean(set && set.has(String(hazardId)));
}

function markAlertDelivered(userId, hazardId) {
  const uid = String(userId);
  if (!deliveredAlerts.has(uid)) deliveredAlerts.set(uid, new Set());
  deliveredAlerts.get(uid).add(String(hazardId));
}

function buildAlertPayload(hazard, match) {
  const advisory = buildHazardAdvisory(hazard.type);
  return {
    hazard: sanitizeHazard(hazard),
    distanceKm: match.distanceKm,
    bearingToHazard: match.bearingToHazard,
    matchMode: match.matchMode,
    headline: advisory.headline,
    message: advisory.message,
    recommendations: advisory.recommendations,
    alertedAt: new Date().toISOString()
  };
}

/** Notify all currently tracked vehicles matching a newly reported hazard */
function dispatchHazardToApproachingVehicles(hazard) {
  if (!ioRef) return [];
  const alertedUsers = [];

  for (const [uid, vehicle] of activeVehicles.entries()) {
    if (wasAlertDelivered(uid, hazard._id)) continue;
    const match = evaluateHazardMatch(vehicle, hazard, { alertRangeKm: DEFAULT_ALERT_RANGE_KM });
    if (match.matched) {
      markAlertDelivered(uid, hazard._id);
      ioRef.to(`user:${uid}`).emit('roadahead:hazard-alert', buildAlertPayload(hazard, match));
      alertedUsers.push(uid);
    }
  }
  return alertedUsers;
}

/** Match a single driver's updated location against all active non-expired hazards */
async function evaluateVehicleAgainstActiveHazards(vehicle) {
  if (!ioRef || mongoose.connection.readyState !== 1) return [];
  const now = new Date();
  const activeHazards = await Hazard.find({
    status: 'Active',
    expiresAt: { $gt: now },
    isSimulation: { $ne: true }
  }).lean();
  const alerts = [];

  for (const hazard of activeHazards) {
    if (wasAlertDelivered(vehicle.userId, hazard._id)) continue;
    const match = evaluateHazardMatch(vehicle, hazard, { alertRangeKm: DEFAULT_ALERT_RANGE_KM, now });
    if (match.matched) {
      markAlertDelivered(vehicle.userId, hazard._id);
      const payload = buildAlertPayload(hazard, match);
      ioRef.to(`user:${vehicle.userId}`).emit('roadahead:hazard-alert', payload);
      alerts.push(payload);
    }
  }
  return alerts;
}

/** Shared hazard creation logic used by both REST and Socket.IO */
async function createOrReinforceHazard({ userId, type, latitude, longitude, heading, severity, description }) {
  if (!HAZARD_TYPES.includes(type)) {
    throw Object.assign(new Error(`Invalid hazard type. Allowed: ${HAZARD_TYPES.join(', ')}`), { status: 400 });
  }
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!isValidCoord(lat, lng)) {
    throw Object.assign(new Error('Valid GPS latitude (-90..90) and longitude (-180..180) are required'), { status: 400 });
  }
  const sev = severity || 'Medium';
  if (!HAZARD_SEVERITIES.includes(sev)) {
    throw Object.assign(new Error(`Invalid severity. Allowed: ${HAZARD_SEVERITIES.join(', ')}`), { status: 400 });
  }

  // Rate limit
  const uid = String(userId);
  const prevAt = lastReportAt.get(uid) || 0;
  if (Date.now() - prevAt < REPORT_COOLDOWN_MS) {
    throw Object.assign(new Error('Please wait a few seconds before submitting another hazard report.'), { status: 429 });
  }
  lastReportAt.set(uid, Date.now());

  const normalizedHeading = normalizeHeading(heading ?? activeVehicles.get(uid)?.heading ?? null);
  const now = new Date();

  // Duplicate report prevention: check Active same-type REAL hazard within 0.5 km in last 10 mins
  const recentSameType = await Hazard.find({
    type,
    status: 'Active',
    isSimulation: { $ne: true },
    expiresAt: { $gt: now },
    createdAt: { $gte: new Date(now.getTime() - DUPLICATE_WINDOW_MS) }
  });
  for (const existing of recentSameType) {
    if (haversineDistanceKm(lat, lng, existing.latitude, existing.longitude) <= DUPLICATE_RADIUS_KM) {
      existing.confidence = (existing.confidence || 1) + 1;
      await existing.save();
      if (ioRef) {
        ioRef.emit('roadahead:hazard-updated', sanitizeHazard(existing));
      }
      return { hazard: existing, deduplicated: true, alertedCount: 0 };
    }
  }

  let vehicleId = null;
  try {
    const v = await Vehicle.findOne({ userId }).select('_id').lean();
    if (v) vehicleId = v._id;
  } catch {
    // Optional association
  }

  const ttlMins = HAZARD_TTL_MINUTES[type] || 60;
  const hazard = new Hazard({
    type,
    latitude: lat,
    longitude: lng,
    heading: normalizedHeading,
    severity: sev,
    description: typeof description === 'string' ? description.trim().slice(0, 300) : '',
    reportedBy: userId,
    vehicleId,
    status: 'Active',
    confidence: 1,
    expiresAt: new Date(now.getTime() + ttlMins * 60 * 1000)
  });

  await hazard.save();
  const alerted = dispatchHazardToApproachingVehicles(hazard);

  if (ioRef) {
    ioRef.emit('roadahead:hazard-updated', sanitizeHazard(hazard));
  }

  return { hazard, deduplicated: false, alertedCount: alerted.length };
}

/** Sweep expired hazards automatically so old reports never trigger new alerts */
export async function expireOldHazards() {
  if (mongoose.connection.readyState !== 1) return 0;
  const now = new Date();
  const expired = await Hazard.find({ status: 'Active', expiresAt: { $lte: now } }).select('_id isSimulation').lean();
  if (!expired.length) return 0;

  const ids = expired.map((h) => h._id);
  await Hazard.updateMany({ _id: { $in: ids } }, { $set: { status: 'Expired' } });

  if (ioRef) {
    for (const h of expired) {
      if (!h.isSimulation) {
        ioRef.emit('roadahead:hazard-expired', { id: String(h._id), expiredAt: now.toISOString() });
      }
    }
  }
  return ids.length;
}

/** Verify JWT token from Socket.IO handshake */
async function authenticateSocketUser(socket) {
  const raw =
    socket.handshake?.auth?.token ||
    socket.handshake?.headers?.authorization ||
    '';
  const token = String(raw).replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;

  try {
    const secret = process.env.JWT_SECRET || 'drivesentra_jwt_secret_key_123';
    const decoded = jwt.verify(token, secret);
    if (!decoded?.id || mongoose.connection.readyState !== 1) return null;
    const user = await User.findById(decoded.id).select('_id').lean();
    return user ? String(user._id) : null;
  } catch {
    return null;
  }
}

/** Helpers for completely isolated SIMULATED RoadAhead matching */
function simAlertKey(sessionId, simVehicleId) {
  return `${sessionId}:${simVehicleId}`;
}

function wasSimAlertDelivered(sessionId, simVehicleId, hazardId) {
  const set = simDeliveredAlerts.get(simAlertKey(sessionId, simVehicleId));
  return Boolean(set && set.has(String(hazardId)));
}

function markSimAlertDelivered(sessionId, simVehicleId, hazardId) {
  const key = simAlertKey(sessionId, simVehicleId);
  if (!simDeliveredAlerts.has(key)) simDeliveredAlerts.set(key, new Set());
  simDeliveredAlerts.get(key).add(String(hazardId));
}

function buildSimAlertPayload(hazard, match, sessionId) {
  const advisory = buildHazardAdvisory(hazard.type);
  return {
    isSimulation: true,
    simulationSessionId: sessionId,
    hazard: {
      ...sanitizeHazard(hazard),
      isSimulation: true,
      simulationSessionId: sessionId
    },
    distanceKm: match.distanceKm,
    bearingToHazard: match.bearingToHazard,
    matchMode: match.matchMode,
    headline: advisory.headline,
    message: advisory.message,
    recommendations: advisory.recommendations,
    alertedAt: new Date().toISOString()
  };
}

function dispatchSimHazard(hazard, sessionId) {
  if (!ioRef) return [];
  const fleet = simActiveVehicles.get(sessionId);
  if (!fleet) return [];
  const alerted = [];

  for (const [vid, veh] of fleet.entries()) {
    if (wasSimAlertDelivered(sessionId, vid, hazard._id)) continue;
    const match = evaluateHazardMatch(
      { userId: vid, latitude: veh.latitude, longitude: veh.longitude, heading: veh.heading },
      { ...hazard.toObject?.() || hazard, reportedBy: hazard.reportedBySimVehicleId },
      { alertRangeKm: DEFAULT_ALERT_RANGE_KM }
    );
    if (match.matched) {
      markSimAlertDelivered(sessionId, vid, hazard._id);
      ioRef.to(`simra:${sessionId}:${vid}`).emit('sim:roadahead:hazard-alert', buildSimAlertPayload(hazard, match, sessionId));
      alerted.push(vid);
    }
  }
  return alerted;
}

async function evaluateSimVehicleAgainstHazards(veh) {
  if (!ioRef || mongoose.connection.readyState !== 1) return [];
  const now = new Date();
  const hazards = await Hazard.find({
    isSimulation: true,
    simulationSessionId: veh.simulationSessionId,
    status: 'Active',
    expiresAt: { $gt: now }
  }).lean();

  const alerts = [];
  for (const h of hazards) {
    if (wasSimAlertDelivered(veh.simulationSessionId, veh.simVehicleId, h._id)) continue;
    const match = evaluateHazardMatch(
      { userId: veh.simVehicleId, latitude: veh.latitude, longitude: veh.longitude, heading: veh.heading },
      { ...h, reportedBy: h.reportedBySimVehicleId },
      { alertRangeKm: DEFAULT_ALERT_RANGE_KM, now }
    );
    if (match.matched) {
      markSimAlertDelivered(veh.simulationSessionId, veh.simVehicleId, h._id);
      const payload = buildSimAlertPayload(h, match, veh.simulationSessionId);
      ioRef.to(`simra:${veh.simulationSessionId}:${veh.simVehicleId}`).emit('sim:roadahead:hazard-alert', payload);
      alerts.push(payload);
    }
  }
  return alerts;
}

async function createSimHazard({ simulationSessionId, simVehicleId, type, latitude, longitude, heading, severity, description }) {
  if (!isValidSimSessionId(simulationSessionId)) {
    throw Object.assign(new Error('Invalid simulationSessionId (expected SIM3D_*)'), { status: 400 });
  }
  if (!simVehicleId || typeof simVehicleId !== 'string') {
    throw Object.assign(new Error('simVehicleId is required'), { status: 400 });
  }
  if (!HAZARD_TYPES.includes(type)) {
    throw Object.assign(new Error(`Invalid hazard type. Allowed: ${HAZARD_TYPES.join(', ')}`), { status: 400 });
  }
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!isValidCoord(lat, lng)) {
    throw Object.assign(new Error('Valid virtual latitude and longitude are required'), { status: 400 });
  }
  const sev = severity || 'Medium';
  if (!HAZARD_SEVERITIES.includes(sev)) {
    throw Object.assign(new Error(`Invalid severity. Allowed: ${HAZARD_SEVERITIES.join(', ')}`), { status: 400 });
  }

  const now = new Date();
  const normalizedHeading = normalizeHeading(heading);

  // Duplicate check strictly within the same simulation session
  const existingSame = await Hazard.find({
    isSimulation: true,
    simulationSessionId,
    type,
    status: 'Active',
    expiresAt: { $gt: now },
    createdAt: { $gte: new Date(now.getTime() - DUPLICATE_WINDOW_MS) }
  });
  for (const ex of existingSame) {
    if (haversineDistanceKm(lat, lng, ex.latitude, ex.longitude) <= DUPLICATE_RADIUS_KM) {
      ex.confidence = (ex.confidence || 1) + 1;
      await ex.save();
      return { hazard: ex, deduplicated: true, alertedCount: 0 };
    }
  }

  const ttlMins = HAZARD_TTL_MINUTES[type] || 60;
  const hazard = new Hazard({
    type,
    latitude: lat,
    longitude: lng,
    heading: normalizedHeading,
    severity: sev,
    description: typeof description === 'string' ? description.trim().slice(0, 300) : '',
    reportedBy: null,
    isSimulation: true,
    simulationSessionId,
    reportedBySimVehicleId: simVehicleId,
    status: 'Active',
    confidence: 1,
    expiresAt: new Date(now.getTime() + ttlMins * 60 * 1000)
  });

  await hazard.save();
  const alerted = dispatchSimHazard(hazard, simulationSessionId);
  return { hazard, deduplicated: false, alertedCount: alerted.length };
}

/**
 * Attach RoadAhead real-time events to the EXISTING Socket.IO server.
 * Does NOT create a second Socket.IO server.
 */
export function attachRoadAheadSocket(io) {
  ioRef = io;

  if (!expiryTimer) {
    expiryTimer = setInterval(() => {
      expireOldHazards().catch((err) => console.warn('[RoadAhead] Expiry sweep warning:', err.message));
    }, 60 * 1000);
    if (expiryTimer.unref) expiryTimer.unref();
  }

  io.on('connection', async (socket) => {
    const userId = await authenticateSocketUser(socket);
    if (userId) {
      socket.data.roadaheadUserId = userId;
      socket.join(`user:${userId}`);
    }

    socket.on('roadahead:location-update', async (payload, ack) => {
      try {
        const uid = socket.data.roadaheadUserId || (await authenticateSocketUser(socket));
        if (!uid) {
          if (typeof ack === 'function') ack({ success: false, error: 'Unauthorized' });
          return;
        }
        socket.data.roadaheadUserId = uid;
        socket.join(`user:${uid}`);

        const lat = Number(payload?.latitude);
        const lng = Number(payload?.longitude);
        if (!isValidCoord(lat, lng)) {
          if (typeof ack === 'function') ack({ success: false, error: 'Invalid GPS coordinates' });
          return;
        }

        const vehicleState = {
          userId: uid,
          vehicleId: payload?.vehicleId || null,
          latitude: lat,
          longitude: lng,
          heading: normalizeHeading(payload?.heading),
          speed: typeof payload?.speed === 'number' && Number.isFinite(payload.speed) ? payload.speed : null,
          updatedAt: Date.now()
        };
        activeVehicles.set(uid, vehicleState);

        const matchedAlerts = await evaluateVehicleAgainstActiveHazards(vehicleState);
        if (typeof ack === 'function') ack({ success: true, matchedAlerts: matchedAlerts.length });
      } catch (err) {
        console.error('[RoadAhead] location-update error:', err.message);
        if (typeof ack === 'function') ack({ success: false, error: err.message });
      }
    });

    socket.on('roadahead:report-hazard', async (payload, ack) => {
      try {
        const uid = socket.data.roadaheadUserId || (await authenticateSocketUser(socket));
        if (!uid) {
          if (typeof ack === 'function') ack({ success: false, error: 'Unauthorized' });
          return;
        }
        const result = await createOrReinforceHazard({ ...payload, userId: uid });
        if (typeof ack === 'function') {
          ack({
            success: true,
            deduplicated: result.deduplicated,
            alertedCount: result.alertedCount,
            data: sanitizeHazard(result.hazard, uid)
          });
        }
      } catch (err) {
        if (typeof ack === 'function') ack({ success: false, error: err.message });
      }
    });

    socket.on('roadahead:resolve-hazard', async (payload, ack) => {
      try {
        const uid = socket.data.roadaheadUserId || (await authenticateSocketUser(socket));
        if (!uid) {
          if (typeof ack === 'function') ack({ success: false, error: 'Unauthorized' });
          return;
        }
        const hazard = await Hazard.findById(payload?.hazardId);
        if (!hazard) {
          if (typeof ack === 'function') ack({ success: false, error: 'Hazard not found' });
          return;
        }
        if (String(hazard.reportedBy) !== String(uid)) {
          if (typeof ack === 'function') ack({ success: false, error: 'Only the reporting driver can resolve this hazard' });
          return;
        }
        hazard.status = 'Resolved';
        await hazard.save();
        if (ioRef) ioRef.emit('roadahead:hazard-updated', sanitizeHazard(hazard));
        if (typeof ack === 'function') ack({ success: true, data: sanitizeHazard(hazard, uid) });
      } catch (err) {
        if (typeof ack === 'function') ack({ success: false, error: err.message });
      }
    });

    socket.on('roadahead:stop-tracking', () => {
      const uid = socket.data.roadaheadUserId;
      if (uid) activeVehicles.delete(uid);
    });

    // =========================================================================
    // ISOLATED SIMULATOR-TO-ROADAHEAD EVENTS (never mixed with real drivers)
    // =========================================================================
    socket.on('sim:roadahead:location-update', async (payload, ack) => {
      try {
        const sid = String(payload?.simulationSessionId || '').trim();
        const vid = String(payload?.simVehicleId || '').trim();
        if (!isValidSimSessionId(sid) || !vid) {
          if (typeof ack === 'function') ack({ success: false, error: 'Valid simulationSessionId (SIM3D_*) and simVehicleId are required' });
          return;
        }
        const lat = Number(payload?.latitude);
        const lng = Number(payload?.longitude);
        if (!isValidCoord(lat, lng)) {
          if (typeof ack === 'function') ack({ success: false, error: 'Invalid virtual GPS coordinates' });
          return;
        }

        // Leave previous sim room if vehicle switched session
        if (socket.data.simRaKey && socket.data.simRaKey !== `${sid}:${vid}`) {
          const [oldSid, oldVid] = socket.data.simRaKey.split(':');
          socket.leave(`simra:${socket.data.simRaKey}`);
          simActiveVehicles.get(oldSid)?.delete(oldVid);
        }

        socket.data.simRaKey = `${sid}:${vid}`;
        socket.join(`simra:${sid}:${vid}`);

        if (!simActiveVehicles.has(sid)) simActiveVehicles.set(sid, new Map());
        const vehState = {
          simulationSessionId: sid,
          simVehicleId: vid,
          latitude: lat,
          longitude: lng,
          heading: normalizeHeading(payload?.heading),
          speed: typeof payload?.speed === 'number' && Number.isFinite(payload.speed) ? payload.speed : 0,
          updatedAt: Date.now()
        };
        simActiveVehicles.get(sid).set(vid, vehState);

        const alerts = await evaluateSimVehicleAgainstHazards(vehState);
        if (typeof ack === 'function') ack({ success: true, matchedAlerts: alerts.length });
      } catch (err) {
        if (typeof ack === 'function') ack({ success: false, error: err.message });
      }
    });

    socket.on('sim:roadahead:report-hazard', async (payload, ack) => {
      try {
        const result = await createSimHazard({
          simulationSessionId: String(payload?.simulationSessionId || '').trim(),
          simVehicleId: String(payload?.simVehicleId || '').trim(),
          type: payload?.type,
          severity: payload?.severity,
          description: payload?.description,
          latitude: payload?.latitude,
          longitude: payload?.longitude,
          heading: payload?.heading
        });
        if (typeof ack === 'function') {
          ack({
            success: true,
            deduplicated: result.deduplicated,
            alertedCount: result.alertedCount,
            data: {
              ...sanitizeHazard(result.hazard),
              isSimulation: true,
              simulationSessionId: result.hazard.simulationSessionId
            }
          });
        }
      } catch (err) {
        if (typeof ack === 'function') ack({ success: false, error: err.message });
      }
    });

    socket.on('sim:roadahead:resolve-hazard', async (payload, ack) => {
      try {
        const sid = String(payload?.simulationSessionId || '').trim();
        const vid = String(payload?.simVehicleId || '').trim();
        const hazard = await Hazard.findOne({ _id: payload?.hazardId, isSimulation: true, simulationSessionId: sid });
        if (!hazard) {
          if (typeof ack === 'function') ack({ success: false, error: 'Simulated hazard not found' });
          return;
        }
        if (hazard.reportedBySimVehicleId !== vid) {
          if (typeof ack === 'function') ack({ success: false, error: 'Only the reporting simulator vehicle can resolve this hazard' });
          return;
        }
        hazard.status = 'Resolved';
        await hazard.save();
        if (typeof ack === 'function') ack({ success: true, data: sanitizeHazard(hazard) });
      } catch (err) {
        if (typeof ack === 'function') ack({ success: false, error: err.message });
      }
    });

    socket.on('sim:roadahead:leave', () => {
      if (socket.data.simRaKey) {
        const [sid, vid] = socket.data.simRaKey.split(':');
        simActiveVehicles.get(sid)?.delete(vid);
        socket.leave(`simra:${socket.data.simRaKey}`);
        socket.data.simRaKey = null;
      }
    });

    socket.on('disconnect', () => {
      const uid = socket.data.roadaheadUserId;
      if (uid) {
        // Safely remove disconnected driver so no stale delivery occurs
        activeVehicles.delete(uid);
      }
      if (socket.data.simRaKey) {
        const [sid, vid] = socket.data.simRaKey.split(':');
        simActiveVehicles.get(sid)?.delete(vid);
      }
    });
  });
}

// REST API Router (/api/roadahead/*) — all protected by existing JWT authMiddleware
const router = express.Router();

router.get('/hazards', authMiddleware, async (req, res) => {
  try {
    await expireOldHazards();
    const now = new Date();
    const hazards = await Hazard.find({
      status: 'Active',
      expiresAt: { $gt: now },
      isSimulation: { $ne: true }
    })
      .sort({ createdAt: -1 })
      .limit(100);
    return res.status(200).json({
      success: true,
      data: hazards.map((h) => sanitizeHazard(h, req.user._id))
    });
  } catch (err) {
    console.error('[RoadAhead] GET /hazards error:', err);
    return res.status(500).json({ error: 'Server error retrieving hazards' });
  }
});

router.post('/hazards', authMiddleware, async (req, res) => {
  try {
    const result = await createOrReinforceHazard({
      userId: req.user._id,
      type: req.body?.type,
      latitude: req.body?.latitude,
      longitude: req.body?.longitude,
      heading: req.body?.heading,
      severity: req.body?.severity,
      description: req.body?.description
    });
    return res.status(result.deduplicated ? 200 : 201).json({
      success: true,
      deduplicated: result.deduplicated,
      alertedCount: result.alertedCount,
      data: sanitizeHazard(result.hazard, req.user._id)
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Server error reporting hazard' });
  }
});

router.patch('/hazards/:id/resolve', authMiddleware, async (req, res) => {
  try {
    const hazard = await Hazard.findById(req.params.id);
    if (!hazard) {
      return res.status(404).json({ error: 'Hazard not found' });
    }
    if (String(hazard.reportedBy) !== String(req.user._id)) {
      return res.status(403).json({ error: 'Only the reporting driver can resolve this hazard' });
    }
    hazard.status = 'Resolved';
    await hazard.save();
    if (ioRef) {
      ioRef.emit('roadahead:hazard-updated', sanitizeHazard(hazard));
    }
    return res.status(200).json({
      success: true,
      data: sanitizeHazard(hazard, req.user._id)
    });
  } catch (err) {
    console.error('[RoadAhead] PATCH /resolve error:', err);
    return res.status(500).json({ error: 'Server error resolving hazard' });
  }
});

router.post('/location', authMiddleware, async (req, res) => {
  try {
    const lat = Number(req.body?.latitude);
    const lng = Number(req.body?.longitude);
    if (!isValidCoord(lat, lng)) {
      return res.status(400).json({ error: 'Valid GPS latitude and longitude are required' });
    }
    const uid = String(req.user._id);
    const vehicleState = {
      userId: uid,
      vehicleId: req.body?.vehicleId || null,
      latitude: lat,
      longitude: lng,
      heading: normalizeHeading(req.body?.heading),
      speed: typeof req.body?.speed === 'number' && Number.isFinite(req.body.speed) ? req.body.speed : null,
      updatedAt: Date.now()
    };
    activeVehicles.set(uid, vehicleState);

    const matchedAlerts = await evaluateVehicleAgainstActiveHazards(vehicleState);
    return res.status(200).json({
      success: true,
      alerts: matchedAlerts
    });
  } catch (err) {
    console.error('[RoadAhead] POST /location error:', err);
    return res.status(500).json({ error: 'Server error updating location' });
  }
});

export default router;


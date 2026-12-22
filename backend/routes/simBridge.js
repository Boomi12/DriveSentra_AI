import express from 'express';
import mongoose from 'mongoose';
import DigitalTwin from '../models/DigitalTwin.js';
import AgentRecommendation from '../models/AgentRecommendation.js';
import DriverStatus from '../models/DriverStatus.js';
import EmergencyAlert from '../models/EmergencyAlert.js';
import { evaluateAgents } from '../utils/aiEngine.js';
import { computeSimRisk } from '../utils/simRiskEngine.js';

export function getSessionTripId(sessionId) {
  return `SIM_LIVE_${sessionId}`;
}

// In-memory authoritative state for the active simulation session
let activeSession = null;
let lastDriverLogAt = 0;
let lastSosState = false;
let ioRef = null;

function generateSessionId() {
  return 'SIM3D_' + Date.now().toString(36).toUpperCase() + '_' + Math.random().toString(36).substring(2, 6).toUpperCase();
}

function mapWeatherForTwin(weather, fogDensity = 0) {
  const w = (weather || 'clear').toLowerCase();
  if (w === 'storm') return 'thunderstorm';
  if (w === 'heavy_rain' || w === 'light_rain') return 'rain';
  if (Number(fogDensity) >= 45) return 'fog';
  return 'clear';
}

function mapTrafficForTwin(traffic) {
  const t = (traffic || 'low').toLowerCase();
  if (t === 'heavy' || t === 'congested') return 'heavy';
  if (t === 'moderate') return 'normal';
  return 'light';
}

function evaluateFatigueState(level) {
  const n = Number(level);
  if (n < 40) return { driverState: 'Safe', breakNeeded: false };
  if (n <= 70) return { driverState: 'Drowsy', breakNeeded: false };
  if (n <= 80) return { driverState: 'Warning', breakNeeded: true };
  return { driverState: 'Critical', breakNeeded: true };
}

function buildDefaultState(sessionId) {
  return {
    simulationSessionId: sessionId,
    isSimulation: true,
    tripId: getSessionTripId(sessionId),
    running: false,
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    vehicle: {
      vehicleType: 'EV',
      speed: 0,
      rpm: 0,
      gear: 'N',
      steeringAngle: 0,
      throttle: 0,
      brake: 0,
      fuelOrBatteryLevel: 85,
      range: 340,
      maxRange: 400,
      engineTemp: 38,
      motorStatus: 'READY',
      energyConsumption: 0,
      healthStatus: 'good',
      headlightsOn: false,
      leftSignal: false,
      rightSignal: false,
      hazardLights: false,
      odometerKm: 0
    },
    environment: {
      weather: 'clear',
      rainIntensity: 0,
      fogDensity: 0,
      visibility: 100,
      traffic: 'low',
      trafficDensity: 20,
      roadCondition: 'dry',
      lighting: 'day'
    },
    driver: {
      fatigueLevel: 15,
      distractionStatus: 'focused',
      breakNeeded: false
    },
    emergencySosActive: false,
    riskAssessment: {
      score: 10,
      level: 'Low',
      factors: ['Nominal driving conditions']
    },
    twin: null,
    agents: null,
    lastDriverStatus: null,
    lastEmergencyAlert: null
  };
}

/**
 * Process incoming simulator telemetry through Digital Twin, Risk Engine,
 * AI Agents, DriverStatus (throttled), and EmergencyAlert (simulated only).
 */
async function processTelemetry(payload = {}) {
  const sessionId = payload.simulationSessionId || activeSession?.simulationSessionId || generateSessionId();
  const base = activeSession && activeSession.simulationSessionId === sessionId
    ? activeSession
    : buildDefaultState(sessionId);

  const vehicle = {
    ...base.vehicle,
    ...(payload.vehicle || {})
  };
  const environment = {
    ...base.environment,
    ...(payload.environment || {})
  };
  const driver = {
    ...base.driver,
    ...(payload.driver || {})
  };
  const emergencySosActive = Boolean(payload.emergencySosActive ?? base.emergencySosActive);
  const running = Boolean(payload.running ?? base.running);

  // Compute composite risk
  const riskAssessment = computeSimRisk({ vehicle, environment, driver, emergencySosActive });

  // Evaluate fatigue tier
  const { driverState, breakNeeded } = evaluateFatigueState(driver.fatigueLevel);
  driver.breakNeeded = breakNeeded || Boolean(driver.breakNeeded);

  const mappedWeather = mapWeatherForTwin(environment.weather, environment.fogDensity);
  const mappedTraffic = mapTrafficForTwin(environment.traffic);
  const fuelOrBat = Number(vehicle.fuelOrBatteryLevel ?? 85);
  const isFuelWarning = vehicle.vehicleType === 'EV' ? fuelOrBat < 25 : fuelOrBat < 20;

  let twinRiskLevel = 'low';
  if (riskAssessment.level === 'Critical' || emergencySosActive || vehicle.healthStatus === 'critical') {
    twinRiskLevel = 'critical';
  } else if (riskAssessment.level === 'High') {
    twinRiskLevel = 'high';
  } else if (riskAssessment.level === 'Medium') {
    twinRiskLevel = 'medium';
  }

  const nextStop = driver.breakNeeded
    ? 'Highway Rest Stop'
    : isFuelWarning
      ? (vehicle.vehicleType === 'EV' ? 'EV Fast Charging Station' : 'Fuel Station')
      : environment.roadCondition === 'blockage'
        ? 'Detour Bypass Route'
        : 'Destination Corridor';

  const sessionTripId = getSessionTripId(sessionId);

  const twinPayload = {
    tripId: sessionTripId,
    driverTwin: {
      fatigueLevel: Number(driver.fatigueLevel ?? 15),
      distractionStatus: driver.distractionStatus === 'distracted' ? 'distracted' : 'focused',
      breakNeeded: driver.breakNeeded
    },
    vehicleTwin: {
      vehicleType: vehicle.vehicleType || 'EV',
      fuelOrBatteryLevel: Math.round(fuelOrBat * 10) / 10,
      range: Math.round(Number(vehicle.range ?? 340)),
      healthStatus: vehicle.healthStatus || 'good',
      tripDistance: Math.round((Number(vehicle.odometerKm) || 0) * 10) / 10,
      estimatedUsage: Number(vehicle.energyConsumption || 0),
      fuelWarning: isFuelWarning
    },
    journeyTwin: {
      weather: mappedWeather,
      traffic: mappedTraffic,
      riskLevel: twinRiskLevel,
      weatherRisk: mappedWeather === 'thunderstorm' ? 'critical' : (['rain', 'fog'].includes(mappedWeather) ? 'medium' : 'low'),
      nextStop
    },
    isSimulation: true,
    simulationSessionId: sessionId,
    updatedAt: new Date()
  };

  // Reuse existing AI Agents Engine
  const syntheticItinerary = {
    tripId: sessionTripId,
    source: 'Simulator Start',
    destination: 'Test Corridor',
    durationDays: 1,
    vehicleType: vehicle.vehicleType || 'EV',
    weatherData: { description: environment.weather.replace('_', ' ') }
  };
  const updatedAgents = evaluateAgents(twinPayload, syntheticItinerary);

  // Persist isolated records if DB is connected (never touches real records)
  let savedTwin = twinPayload;
  let savedDriverStatus = base.lastDriverStatus;
  let savedEmergencyAlert = base.lastEmergencyAlert;

  if (mongoose.connection.readyState === 1) {
    try {
      savedTwin = await DigitalTwin.findOneAndUpdate(
        { tripId: sessionTripId },
        twinPayload,
        { upsert: true, new: true }
      );
      await AgentRecommendation.findOneAndUpdate(
        { tripId: sessionTripId },
        {
          tripId: sessionTripId,
          agents: updatedAgents,
          isSimulation: true,
          simulationSessionId: sessionId,
          updatedAt: new Date()
        },
        { upsert: true, new: true }
      );
    } catch (dbErr) {
      // Fall back cleanly to in-memory payload if DB write fails
      console.warn('[simBridge] DB sync warning:', dbErr.message);
    }
  }

  // Throttle DriverStatus writes to at most once every 3 seconds (or on state change)
  const now = Date.now();
  const prevFatigueState = base.lastDriverStatus?.driverState;
  if (now - lastDriverLogAt > 3000 || prevFatigueState !== driverState) {
    lastDriverLogAt = now;
    const driverDoc = {
      userId: payload.userId || 'SIM_DRIVER',
      fatigueLevel: Number(driver.fatigueLevel ?? 15),
      eyeClosureStatus: driver.fatigueLevel > 75 ? 'Closed' : 'Open',
      blinkCount: driver.fatigueLevel > 70 ? 28 : 14,
      distractionStatus: driver.distractionStatus === 'distracted' ? 'Distracted' : 'Focused',
      driverState,
      breakNeeded: driver.breakNeeded,
      isSimulation: true,
      simulationSessionId: sessionId,
      timestamp: new Date()
    };

    if (mongoose.connection.readyState === 1) {
      try {
        const created = new DriverStatus(driverDoc);
        savedDriverStatus = await created.save();
      } catch {
        savedDriverStatus = { _id: 'sim_ds_' + now, ...driverDoc };
      }
    } else {
      savedDriverStatus = { _id: 'sim_ds_' + now, ...driverDoc };
    }
  }

  // Simulated Emergency SOS pathway — STRICTLY NO EXTERNAL SMS/EMAIL/DISPATCH
  if (emergencySosActive && !lastSosState) {
    const alertDoc = {
      userId: payload.userId || 'SIM_DRIVER',
      driverName: 'Simulated Driver (3D Cockpit)',
      emergencyContactName: 'Simulation Safety Desk',
      emergencyContactPhone: '+0-SIM-ONLY-000',
      emergencyContactEmail: 'sim-only@drivesentra.local',
      currentLocation: 'Simulated Corridor (No real GPS)',
      alertReason: `[SIMULATION ONLY] SOS triggered inside 3D Cockpit Simulator (Session: ${sessionId}). Risk: ${riskAssessment.score}/100.`,
      alertStatus: 'Simulated',
      isSimulation: true,
      simulationSessionId: sessionId,
      sentAt: new Date()
    };
    console.log(`[SIMULATION ONLY — NO REAL DISPATCH] Simulated SOS logged for session ${sessionId}`);

    if (mongoose.connection.readyState === 1) {
      try {
        const created = new EmergencyAlert(alertDoc);
        savedEmergencyAlert = await created.save();
      } catch {
        savedEmergencyAlert = { _id: 'sim_ea_' + now, ...alertDoc };
      }
    } else {
      savedEmergencyAlert = { _id: 'sim_ea_' + now, ...alertDoc };
    }
  }
  lastSosState = emergencySosActive;

  activeSession = {
    simulationSessionId: sessionId,
    isSimulation: true,
    tripId: sessionTripId,
    running,
    startedAt: base.startedAt,
    updatedAt: new Date().toISOString(),
    vehicle,
    environment,
    driver,
    emergencySosActive,
    riskAssessment,
    twin: savedTwin,
    agents: updatedAgents,
    lastDriverStatus: savedDriverStatus,
    lastEmergencyAlert: savedEmergencyAlert
  };

  if (ioRef) {
    ioRef.emit('sim:state-updated', activeSession);
  }

  return activeSession;
}

/**
 * End the active simulation session while preserving all historical
 * isSimulation: true records in MongoDB Atlas.
 */
async function resetActiveSession(sessionId) {
  const targetSessionId = sessionId || activeSession?.simulationSessionId;

  activeSession = null;
  lastSosState = false;
  lastDriverLogAt = 0;

  if (ioRef) {
    ioRef.emit('sim:session-reset', {
      simulationSessionId: targetSessionId || null,
      timestamp: new Date().toISOString()
    });
  }

  return { clearedSessionId: targetSessionId || null, historyPreserved: true };
}

/**
 * Attach Socket.IO listeners for real-time bi-directional sync between
 * the standalone 3D Simulator and the main DriveSentra AI application.
 */
export function attachSimSocket(io) {
  ioRef = io;

  io.on('connection', (socket) => {
    // Immediately send current simulation state to newly connected tab (if active)
    if (activeSession) {
      socket.emit('sim:state-updated', activeSession);
    } else {
      socket.emit('sim:session-reset', { simulationSessionId: null, timestamp: new Date().toISOString() });
    }

    socket.on('sim:telemetry', async (payload, ack) => {
      try {
        const updated = await processTelemetry(payload);
        if (typeof ack === 'function') ack({ success: true, sessionId: updated.simulationSessionId });
      } catch (err) {
        console.error('[simBridge] Socket telemetry error:', err);
        if (typeof ack === 'function') ack({ success: false, error: err.message });
      }
    });

    socket.on('sim:reset', async (payload, ack) => {
      try {
        const result = await resetActiveSession(payload?.simulationSessionId);
        if (typeof ack === 'function') ack({ success: true, ...result });
      } catch (err) {
        console.error('[simBridge] Socket reset error:', err);
        if (typeof ack === 'function') ack({ success: false, error: err.message });
      }
    });
  });
}

// REST Router (/api/sim/*)
const router = express.Router();

router.post('/session/start', async (req, res) => {
  try {
    const sessionId = generateSessionId();
    const initial = await processTelemetry({
      simulationSessionId: sessionId,
      running: true,
      vehicle: req.body?.vehicle,
      environment: req.body?.environment,
      driver: req.body?.driver,
      userId: req.body?.userId
    });
    return res.status(200).json({ success: true, data: initial });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/state', async (req, res) => {
  try {
    const updated = await processTelemetry(req.body || {});
    return res.status(200).json({ success: true, data: updated });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/reset', async (req, res) => {
  try {
    const result = await resetActiveSession(req.body?.simulationSessionId);
    return res.status(200).json({
      success: true,
      message: 'Active simulation session ended. Historical simulation records and all real user, vehicle, trip, and emergency data remain preserved.',
      ...result
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/status', (req, res) => {
  return res.status(200).json({
    success: true,
    active: Boolean(activeSession),
    data: activeSession
  });
});

export default router;


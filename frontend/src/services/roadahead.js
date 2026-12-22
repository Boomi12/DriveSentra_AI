import { io } from 'socket.io-client';
import api from './api';

const BACKEND_URL = 'http://localhost:5000';

let socket = null;
let watchId = null;
let lastSentAt = 0;
const seenAlertIds = new Set();

export function getRoadAheadSocket() {
  const token = localStorage.getItem('gd_token');
  if (!token) return null;

  if (socket && socket.connected) return socket;
  if (socket) {
    socket.auth = { token };
    socket.connect();
    return socket;
  }

  socket = io(BACKEND_URL, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1500
  });

  socket.on('roadahead:hazard-alert', (payload) => {
    const id = payload?.hazard?.id;
    if (!id || seenAlertIds.has(id)) return;
    seenAlertIds.add(id);
    window.dispatchEvent(new CustomEvent('roadahead-alert', { detail: payload }));
  });

  socket.on('roadahead:hazard-updated', (hazard) => {
    window.dispatchEvent(new CustomEvent('roadahead-hazard-updated', { detail: hazard }));
  });

  socket.on('roadahead:hazard-expired', (info) => {
    window.dispatchEvent(new CustomEvent('roadahead-hazard-expired', { detail: info }));
  });

  return socket;
}

export function disconnectRoadAhead() {
  stopLocationTracking();
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  seenAlertIds.clear();
}

export function startLocationTracking({ onPosition, onError, vehicleId = null } = {}) {
  if (!navigator.geolocation) {
    onError?.('Geolocation is not supported by this browser.');
    return false;
  }
  stopLocationTracking();

  const sock = getRoadAheadSocket();
  watchId = navigator.geolocation.watchPosition(
    (pos) => {
      const coords = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        heading: pos.coords.heading !== null && !Number.isNaN(pos.coords.heading) ? pos.coords.heading : null,
        speed: pos.coords.speed !== null && !Number.isNaN(pos.coords.speed) ? Math.round(pos.coords.speed * 3.6) : null,
        accuracy: Math.round(pos.coords.accuracy || 0),
        vehicleId
      };
      onPosition?.(coords);

      // Throttle backend updates to once every 4 seconds
      const now = Date.now();
      if (now - lastSentAt >= 4000) {
        lastSentAt = now;
        if (sock && sock.connected) {
          sock.emit('roadahead:location-update', coords);
        } else {
          api.post('/roadahead/location', coords).catch(() => {});
        }
      }
    },
    (err) => {
      let msg = 'Unable to acquire GPS location.';
      if (err.code === err.PERMISSION_DENIED) {
        msg = 'Location permission denied. Please enable GPS access in your browser and retry.';
      } else if (err.code === err.POSITION_UNAVAILABLE) {
        msg = 'GPS position is currently unavailable.';
      } else if (err.code === err.TIMEOUT) {
        msg = 'GPS request timed out. Please retry.';
      }
      onError?.(msg);
    },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 12000 }
  );

  return true;
}

export function stopLocationTracking() {
  if (watchId !== null && navigator.geolocation) {
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }
  if (socket && socket.connected) {
    socket.emit('roadahead:stop-tracking');
  }
}

export function fetchCurrentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation is not supported by this browser.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          heading: pos.coords.heading !== null && !Number.isNaN(pos.coords.heading) ? pos.coords.heading : null,
          speed: pos.coords.speed !== null && !Number.isNaN(pos.coords.speed) ? Math.round(pos.coords.speed * 3.6) : null,
          accuracy: Math.round(pos.coords.accuracy || 0)
        }),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(new Error('Location permission denied. Please enable GPS access and retry.'));
        } else {
          reject(new Error(err.message || 'Failed to obtain GPS location.'));
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });
}

// REST API helpers
export const getActiveHazards = async () => {
  const res = await api.get('/roadahead/hazards');
  return res.data;
};

export const reportHazard = async (hazardData) => {
  const res = await api.post('/roadahead/hazards', hazardData);
  return res.data;
};

export const resolveHazard = async (hazardId) => {
  const res = await api.patch(`/roadahead/hazards/${hazardId}/resolve`);
  return res.data;
};


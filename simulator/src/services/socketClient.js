import { io } from 'socket.io-client';
import { useSimStore } from '../store/useSimStore.js';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';

let socket = null;
let publishTimer = null;

function buildTelemetryPayload() {
  const s = useSimStore.getState();
  return {
    simulationSessionId: s.simulationSessionId,
    isSimulation: true,
    running: s.running,
    emergencySosActive: s.emergencySosActive,
    vehicle: {
      vehicleType: s.vehicle.vehicleType,
      speed: Math.round(s.vehicle.speed * 10) / 10,
      rpm: s.vehicle.rpm,
      gear: s.vehicle.gear,
      steeringAngle: Math.round(s.vehicle.steeringAngle * 100) / 100,
      throttle: s.vehicle.throttle,
      brake: s.vehicle.brake,
      fuelOrBatteryLevel: Math.round(s.vehicle.fuelOrBatteryLevel * 10) / 10,
      range: s.vehicle.range,
      maxRange: s.vehicle.maxRange,
      engineTemp: s.vehicle.engineTemp,
      motorStatus: s.vehicle.motorStatus,
      energyConsumption: s.vehicle.energyConsumption,
      healthStatus: s.vehicle.healthStatus,
      headlightsOn: s.vehicle.headlightsOn,
      leftSignal: s.vehicle.leftSignal,
      rightSignal: s.vehicle.rightSignal,
      hazardLights: s.vehicle.hazardLights,
      odometerKm: Math.round(s.vehicle.odometerKm * 100) / 100
    },
    environment: { ...s.environment },
    driver: { ...s.driver }
  };
}

export function publishNow() {
  const payload = buildTelemetryPayload();
  const store = useSimStore.getState();

  if (socket && socket.connected) {
    socket.emit('sim:telemetry', payload, (ack) => {
      if (ack?.success) {
        store.setConnectionStatus('connected', null);
      }
    });
    return;
  }

  // REST fallback if Socket.IO is temporarily reconnecting
  fetch(`${BACKEND_URL}/api/sim/state`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  })
    .then((r) => r.json())
    .then((json) => {
      if (json?.success && json.data?.riskAssessment) {
        store.setSyncFeedback(json.data.riskAssessment);
      }
    })
    .catch((err) => {
      store.setConnectionStatus('error', err.message || 'Backend unreachable');
    });
}

export async function emitReset(sessionId) {
  const store = useSimStore.getState();
  if (socket && socket.connected) {
    socket.emit('sim:reset', { simulationSessionId: sessionId });
    return;
  }
  try {
    await fetch(`${BACKEND_URL}/api/sim/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ simulationSessionId: sessionId })
    });
  } catch (err) {
    store.setConnectionStatus('error', err.message || 'Reset failed');
  }
}

export function startRealtimeBridge() {
  if (socket) return socket;

  const store = useSimStore.getState();
  store.setConnectionStatus('connecting', null);

  socket = io(BACKEND_URL, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 4000
  });

  socket.on('connect', () => {
    useSimStore.getState().setConnectionStatus('connected', null);
    // Push initial state immediately upon connection
    publishNow();
  });

  socket.on('disconnect', () => {
    useSimStore.getState().setConnectionStatus('disconnected', 'Reconnecting to backend...');
  });

  socket.on('connect_error', (err) => {
    useSimStore.getState().setConnectionStatus('error', err.message || 'Backend offline');
  });

  socket.on('sim:state-updated', (data) => {
    const s = useSimStore.getState();
    if (data?.simulationSessionId === s.simulationSessionId && data?.riskAssessment) {
      s.setSyncFeedback(data.riskAssessment);
    }
  });

  // Periodic telemetry publish (4 Hz for smooth real-time updates without flooding DB)
  publishTimer = setInterval(() => {
    const s = useSimStore.getState();
    if (s.running || s.emergencySosActive) {
      publishNow();
    }
  }, 250);

  return socket;
}

export function stopRealtimeBridge() {
  if (publishTimer) {
    clearInterval(publishTimer);
    publishTimer = null;
  }
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}


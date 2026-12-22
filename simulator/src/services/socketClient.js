import { io } from 'socket.io-client';
import { useSimStore } from '../store/useSimStore.js';
import { computeVirtualPosition } from '../physics/virtualCorridor.js';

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

export function pushSimLocationNow() {
  if (!socket || !socket.connected) return;
  const s = useSimStore.getState();
  const pos = computeVirtualPosition({
    startOffsetKm: s.startOffsetKm,
    odometerKm: s.vehicle.odometerKm,
    laneOffsetM: s.vehicle.laneOffset,
    gear: s.vehicle.gear,
    headingOverride: s.headingOverride
  });
  socket.emit('sim:roadahead:location-update', {
    simulationSessionId: s.roadAheadSessionId,
    simVehicleId: s.simVehicleId,
    latitude: pos.latitude,
    longitude: pos.longitude,
    heading: pos.heading,
    speed: Math.round(s.vehicle.speed)
  });
}

export function reportSimHazard({ type, severity, description }) {
  return new Promise((resolve, reject) => {
    if (!socket || !socket.connected) {
      reject(new Error('Simulator backend is disconnected.'));
      return;
    }
    const s = useSimStore.getState();
    const pos = computeVirtualPosition({
      startOffsetKm: s.startOffsetKm,
      odometerKm: s.vehicle.odometerKm,
      laneOffsetM: s.vehicle.laneOffset,
      gear: s.vehicle.gear,
      headingOverride: s.headingOverride
    });
    socket.emit(
      'sim:roadahead:report-hazard',
      {
        simulationSessionId: s.roadAheadSessionId,
        simVehicleId: s.simVehicleId,
        type,
        severity,
        description,
        latitude: pos.latitude,
        longitude: pos.longitude,
        heading: pos.heading
      },
      (ack) => {
        if (ack?.success) resolve(ack);
        else reject(new Error(ack?.error || 'Failed to report simulated hazard'));
      }
    );
  });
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
    // Push initial state and virtual RoadAhead location immediately upon connection
    publishNow();
    pushSimLocationNow();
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

  socket.on('sim:roadahead:hazard-alert', (alert) => {
    const s = useSimStore.getState();
    if (alert?.isSimulation && alert?.simulationSessionId === s.roadAheadSessionId) {
      s.addRoadAheadAlert(alert);
    }
  });

  // Periodic telemetry publish (4 Hz for smooth real-time updates without flooding DB)
  let tickCount = 0;
  publishTimer = setInterval(() => {
    const s = useSimStore.getState();
    if (s.running || s.emergencySosActive) {
      publishNow();
    }
    tickCount += 1;
    if (tickCount % 4 === 0) {
      pushSimLocationNow();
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


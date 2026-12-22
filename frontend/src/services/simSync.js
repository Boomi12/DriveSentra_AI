import { io } from 'socket.io-client';

const BACKEND_URL = 'http://localhost:5000';

let socket = null;
let latestSimState = null;

export function getLatestSimState() {
  return latestSimState;
}

export function initSimSyncListener() {
  if (socket) return socket;

  socket = io(BACKEND_URL, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1500
  });

  socket.on('sim:state-updated', (payload) => {
    if (payload && payload.isSimulation) {
      latestSimState = payload;
      window.dispatchEvent(new CustomEvent('sim-live-update', { detail: payload }));
    }
  });

  socket.on('sim:session-reset', () => {
    latestSimState = null;
    window.dispatchEvent(new CustomEvent('sim-live-update', { detail: null }));
  });

  return socket;
}


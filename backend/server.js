import http from 'http';
import dns from 'dns';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import { Server as SocketIOServer } from 'socket.io';

// Import route files
import itineraryRouter from './routes/itinerary.js';
import placesRouter from './routes/places.js';
import twinRouter from './routes/twin.js';
import agentsRouter from './routes/agents.js';
import authRouter from './routes/auth.js';
import vehicleRouter from './routes/vehicle.js';
import mapsRouter from './routes/maps.js';
import weatherRouter from './routes/weather.js';
import vehicleIntelRouter from './routes/vehicleRoutes.js';
import chargingRouter from './routes/charging.js';
import tripRouter from './routes/trip.js';
import driverRouter from './routes/driver.js';
import emergencyRouter from './routes/emergency.js';
import simBridgeRouter, { attachSimSocket } from './routes/simBridge.js';
import roadaheadRouter, { attachRoadAheadSocket } from './routes/roadahead.js';

// Load environment variables
dotenv.config();

const app = express();
const httpServer = http.createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});
attachSimSocket(io);
attachRoadAheadSocket(io);

const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/drivesentra';

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Configure DNS servers for MongoDB SRV resolution
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
  console.log('Configured Node.js DNS servers for MongoDB SRV resolution: 8.8.8.8, 1.1.1.1');
} catch (dnsErr) {
  console.error('Failed to configure custom DNS servers (continuing with system DNS):', dnsErr);
}

// Database connection
console.log('Connecting to MongoDB...');
mongoose.connect(MONGO_URI)
  .then(() => {
    console.log('Successfully connected to MongoDB database.');
  })
  .catch((err) => {
    if (err && (err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND' || String(err.message).includes('querySrv'))) {
      console.error('MongoDB SRV/DNS resolution error:', err.message);
    }
    console.error('MongoDB database connection error:', err);
    console.log('Backend will run with degraded database status (no db persistence).');
  });

// API Routes
app.use('/api/itinerary', itineraryRouter);
app.use('/api/places', placesRouter);
app.use('/api/twin', twinRouter);
app.use('/api/agents', agentsRouter);
app.use('/api/auth', authRouter);
app.use('/api/vehicle', vehicleIntelRouter);
app.use('/api/vehicle', vehicleRouter);
app.use('/api/charging', chargingRouter);
app.use('/api/maps', mapsRouter);
app.use('/api/weather', weatherRouter);
app.use('/api/trip', tripRouter);
app.use('/api/driver', driverRouter);
app.use('/api/emergency', emergencyRouter);
app.use('/api/sim', simBridgeRouter);
app.use('/api/roadahead', roadaheadRouter);

// Health Check API
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date(),
    databaseConnected: mongoose.connection.readyState === 1
  });
});

// Start Server
httpServer.listen(PORT, () => {
  console.log(`DriveSentra AI Backend Server (with Socket.IO) is running on port ${PORT}`);
});

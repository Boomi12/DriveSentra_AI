import mongoose from 'mongoose';
import { createModelWrapper } from '../utils/mockDb.js';

const AgentDetailSchema = new mongoose.Schema({
  status: { type: String, required: true },
  recommendation: { type: String, required: true },
  confidenceScore: { type: Number, required: true }
});

const AgentRecommendationSchema = new mongoose.Schema({
  tripId: {
    type: String,
    required: true,
    unique: true
  },
  agents: {
    safetyAgent: { type: AgentDetailSchema, required: true },
    routeAgent: { type: AgentDetailSchema, required: true },
    fuelEvAgent: { type: AgentDetailSchema, required: true },
    journeyAgent: { type: AgentDetailSchema, required: true },
    emergencyAgent: { type: AgentDetailSchema, required: true }
  },
  isSimulation: { type: Boolean, default: false },
  simulationSessionId: { type: String, default: null },
  updatedAt: { type: Date, default: Date.now }
});

AgentRecommendationSchema.pre('save', function (next) {
  this.updatedAt = Date.now();
  next();
});

const AgentRecommendationModel = mongoose.model('AgentRecommendation', AgentRecommendationSchema);
export default createModelWrapper('AgentRecommendation', AgentRecommendationSchema, AgentRecommendationModel);

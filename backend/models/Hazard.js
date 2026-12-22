import mongoose from 'mongoose';

export const HAZARD_TYPES = [
  'Heavy Fog',
  'Low Visibility',
  'Heavy Rain',
  'Accident',
  'Slippery Road',
  'Road Blockage',
  'Fallen Tree',
  'Other'
];

export const HAZARD_SEVERITIES = ['Low', 'Medium', 'High'];
export const HAZARD_STATUSES = ['Active', 'Resolved', 'Expired'];

// Default hazard lifetime (minutes) by type
export const HAZARD_TTL_MINUTES = {
  'Heavy Fog': 60,
  'Low Visibility': 45,
  'Heavy Rain': 45,
  'Accident': 90,
  'Slippery Road': 90,
  'Road Blockage': 120,
  'Fallen Tree': 180,
  'Other': 60
};

const HazardSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
      enum: HAZARD_TYPES
    },
    latitude: {
      type: Number,
      required: true,
      min: -90,
      max: 90
    },
    longitude: {
      type: Number,
      required: true,
      min: -180,
      max: 180
    },
    // Optional travel heading (0-360 deg) of the reporting vehicle
    heading: {
      type: Number,
      default: null,
      min: 0,
      max: 360
    },
    severity: {
      type: String,
      required: true,
      enum: HAZARD_SEVERITIES,
      default: 'Medium'
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300
    },
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: function () {
        return !this.isSimulation;
      },
      default: null
    },
    isSimulation: {
      type: Boolean,
      default: false
    },
    simulationSessionId: {
      type: String,
      default: null
    },
    reportedBySimVehicleId: {
      type: String,
      default: null
    },
    vehicleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vehicle',
      default: null
    },
    status: {
      type: String,
      enum: HAZARD_STATUSES,
      default: 'Active'
    },
    confidence: {
      type: Number,
      default: 1,
      min: 1
    },
    expiresAt: {
      type: Date,
      required: true
    }
  },
  {
    timestamps: true
  }
);

HazardSchema.index({ status: 1, expiresAt: 1 });
HazardSchema.index({ isSimulation: 1, simulationSessionId: 1, status: 1, expiresAt: 1 });
HazardSchema.index({ latitude: 1, longitude: 1 });
HazardSchema.index({ reportedBy: 1 });

export default mongoose.model('Hazard', HazardSchema);


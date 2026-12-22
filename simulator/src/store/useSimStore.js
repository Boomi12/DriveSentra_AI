import { create } from 'zustand';
import { VEHICLE_PROFILES, stepVehiclePhysics } from '../physics/vehiclePhysics.js';

function newSessionId() {
  return 'SIM3D_' + Date.now().toString(36).toUpperCase() + '_' + Math.random().toString(36).substring(2, 6).toUpperCase();
}

const initialVehicle = {
  vehicleType: 'EV',
  speed: 0,
  rpm: 0,
  gear: 'D',
  steeringAngle: 0,
  laneOffset: 0,
  throttle: 0,
  brake: 0,
  fuelOrBatteryLevel: 85,
  range: 340,
  maxRange: 400,
  engineTemp: 40,
  motorStatus: 'READY',
  energyConsumption: 0.4,
  healthStatus: 'good',
  headlightsOn: false,
  leftSignal: false,
  rightSignal: false,
  hazardLights: false,
  odometerKm: 0
};

const initialEnvironment = {
  weather: 'clear',       // clear | cloudy | light_rain | heavy_rain | storm
  rainIntensity: 0,       // 0-100
  fogDensity: 0,          // 0-100
  visibility: 100,        // 0-100
  traffic: 'low',         // low | moderate | heavy | congested
  trafficDensity: 20,     // 0-100
  roadCondition: 'dry',   // dry | wet | slippery | damaged | blockage
  lighting: 'day'         // day | sunset | night
};

const initialDriver = {
  fatigueLevel: 15,
  distractionStatus: 'focused',
  breakNeeded: false
};

export const useSimStore = create((set, get) => ({
  simulationSessionId: newSessionId(),
  // Isolated RoadAhead virtual highway session identity (shared between two tabs to demo V2V)
  simVehicleId: 'VEH_' + Math.random().toString(36).substring(2, 7).toUpperCase(),
  roadAheadSessionId: 'SIM3D_HIGHWAY_1',
  startOffsetKm: 0,
  headingOverride: null, // null = auto (0° North in D/N, 180° South in R)
  roadAheadAlerts: [],
  running: false,
  connectionStatus: 'disconnected', // connected | connecting | disconnected | error
  lastSyncAt: null,
  syncError: null,
  riskAssessment: { score: 10, level: 'Low', factors: ['Nominal driving conditions'] },
  tempOverridden: false,
  emergencySosActive: false,

  vehicle: { ...initialVehicle },
  environment: { ...initialEnvironment },
  driver: { ...initialDriver },

  // Live control inputs (updated without re-rendering heavy UI)
  inputs: {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    wheelDrag: 0
  },

  setConnectionStatus: (status, syncError = null) => set({ connectionStatus: status, syncError }),
  setSyncFeedback: (riskAssessment) => set({ lastSyncAt: Date.now(), ...(riskAssessment ? { riskAssessment } : {}) }),

  setRoadAheadSessionId: (val) => set({ roadAheadSessionId: String(val || 'SIM3D_HIGHWAY_1').toUpperCase().replace(/[^A-Z0-9_-]/g, '') }),
  setStartOffsetKm: (km) => set({ startOffsetKm: Math.max(0, Math.min(200, Number(km) || 0)) }),
  setHeadingOverride: (h) => set({ headingOverride: h === null ? null : Number(h) }),
  addRoadAheadAlert: (alert) => set((s) => {
    const id = alert?.hazard?.id;
    if (!id || s.roadAheadAlerts.some((a) => a.hazard?.id === id)) return s;
    return { roadAheadAlerts: [alert, ...s.roadAheadAlerts].slice(0, 4) };
  }),
  dismissRoadAheadAlert: (id) => set((s) => ({
    roadAheadAlerts: s.roadAheadAlerts.filter((a) => a.hazard?.id !== id)
  })),

  setInput: (key, value) => set((s) => ({ inputs: { ...s.inputs, [key]: value } })),

  startSimulation: () => set({ running: true }),
  stopSimulation: () => set({ running: false }),
  toggleRunning: () => set((s) => ({ running: !s.running })),

  setVehicleType: (vehicleType) => {
    const profile = VEHICLE_PROFILES[vehicleType] || VEHICLE_PROFILES.EV;
    set((s) => {
      const pct = s.vehicle.fuelOrBatteryLevel;
      return {
        tempOverridden: false,
        vehicle: {
          ...s.vehicle,
          vehicleType,
          maxRange: profile.maxRange,
          range: Math.round((pct / 100) * profile.maxRange),
          engineTemp: profile.optimalTemp,
          motorStatus: vehicleType === 'EV' ? 'READY' : 'ICE'
        }
      };
    });
  },

  setGear: (gear) => set((s) => ({ vehicle: { ...s.vehicle, gear } })),

  toggleHeadlights: () => set((s) => ({
    vehicle: { ...s.vehicle, headlightsOn: !s.vehicle.headlightsOn }
  })),

  toggleLeftSignal: () => set((s) => ({
    vehicle: {
      ...s.vehicle,
      leftSignal: !s.vehicle.leftSignal,
      rightSignal: false,
      hazardLights: false
    }
  })),

  toggleRightSignal: () => set((s) => ({
    vehicle: {
      ...s.vehicle,
      rightSignal: !s.vehicle.rightSignal,
      leftSignal: false,
      hazardLights: false
    }
  })),

  toggleHazardLights: () => set((s) => ({
    vehicle: {
      ...s.vehicle,
      hazardLights: !s.vehicle.hazardLights,
      leftSignal: false,
      rightSignal: false
    }
  })),

  setFuelOrBattery: (pct) => set((s) => {
    const clamped = Math.max(0, Math.min(100, Number(pct)));
    const profile = VEHICLE_PROFILES[s.vehicle.vehicleType] || VEHICLE_PROFILES.EV;
    return {
      vehicle: {
        ...s.vehicle,
        fuelOrBatteryLevel: clamped,
        range: Math.round((clamped / 100) * profile.maxRange)
      }
    };
  }),

  setEngineTemp: (temp) => set((s) => ({
    tempOverridden: true,
    vehicle: { ...s.vehicle, engineTemp: Number(temp) }
  })),

  setHealthStatus: (healthStatus) => set((s) => ({
    vehicle: { ...s.vehicle, healthStatus }
  })),

  setWeather: (weather) => set((s) => {
    const rainMap = { clear: 0, cloudy: 0, light_rain: 32, heavy_rain: 74, storm: 100 };
    const roadCondition = ['light_rain', 'heavy_rain', 'storm'].includes(weather) && s.environment.roadCondition === 'dry'
      ? 'wet'
      : weather === 'clear' && s.environment.roadCondition === 'wet'
        ? 'dry'
        : s.environment.roadCondition;
    return {
      environment: {
        ...s.environment,
        weather,
        rainIntensity: rainMap[weather] ?? 0,
        roadCondition
      }
    };
  }),

  setRainIntensity: (val) => set((s) => {
    const rainIntensity = Math.max(0, Math.min(100, Number(val)));
    let weather = s.environment.weather;
    if (rainIntensity === 0 && ['light_rain', 'heavy_rain', 'storm'].includes(weather)) weather = 'clear';
    else if (rainIntensity > 85) weather = 'storm';
    else if (rainIntensity > 50) weather = 'heavy_rain';
    else if (rainIntensity > 0) weather = 'light_rain';
    return {
      environment: {
        ...s.environment,
        rainIntensity,
        weather,
        roadCondition: rainIntensity > 20 && s.environment.roadCondition === 'dry' ? 'wet' : s.environment.roadCondition
      }
    };
  }),

  setFogDensity: (val) => set((s) => {
    const fogDensity = Math.max(0, Math.min(100, Number(val)));
    const visibility = Math.max(8, Math.round(100 - fogDensity * 0.92));
    return {
      environment: { ...s.environment, fogDensity, visibility }
    };
  }),

  setTraffic: (traffic) => set((s) => {
    const densityMap = { low: 20, moderate: 50, heavy: 78, congested: 100 };
    return {
      environment: {
        ...s.environment,
        traffic,
        trafficDensity: densityMap[traffic] ?? 20
      }
    };
  }),

  setTrafficDensity: (val) => set((s) => {
    const trafficDensity = Math.max(0, Math.min(100, Number(val)));
    let traffic = 'low';
    if (trafficDensity >= 88) traffic = 'congested';
    else if (trafficDensity >= 65) traffic = 'heavy';
    else if (trafficDensity >= 35) traffic = 'moderate';
    return {
      environment: { ...s.environment, trafficDensity, traffic }
    };
  }),

  setRoadCondition: (roadCondition) => set((s) => ({
    environment: { ...s.environment, roadCondition }
  })),

  setLighting: (lighting) => set((s) => ({
    environment: { ...s.environment, lighting },
    vehicle: {
      ...s.vehicle,
      headlightsOn: lighting === 'night' ? true : s.vehicle.headlightsOn
    }
  })),

  setDriverFatigue: (fatigueLevel) => set((s) => ({
    driver: {
      ...s.driver,
      fatigueLevel: Math.max(0, Math.min(100, Number(fatigueLevel))),
      breakNeeded: Number(fatigueLevel) > 70
    }
  })),

  setDriverDistraction: (distractionStatus) => set((s) => ({
    driver: { ...s.driver, distractionStatus }
  })),

  toggleEmergencySos: () => set((s) => ({
    emergencySosActive: !s.emergencySosActive
  })),

  tickPhysics: (dt) => {
    const state = get();
    const updates = stepVehiclePhysics(state, state.inputs, dt);
    set((s) => ({ vehicle: { ...s.vehicle, ...updates } }));
  },

  resetSimulation: () => set({
    simulationSessionId: newSessionId(),
    running: false,
    tempOverridden: false,
    emergencySosActive: false,
    riskAssessment: { score: 10, level: 'Low', factors: ['Nominal driving conditions'] },
    vehicle: { ...initialVehicle },
    environment: { ...initialEnvironment },
    driver: { ...initialDriver },
    inputs: { throttle: false, brake: false, left: false, right: false, wheelDrag: 0 }
  })
}));


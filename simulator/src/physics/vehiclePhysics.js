/**
 * Pure vehicle dynamics engine for EV, Petrol, and Diesel configurations.
 * Called every animation frame with delta time (seconds).
 */

export const VEHICLE_PROFILES = {
  EV: {
    label: 'Electric Vehicle (EV)',
    maxSpeed: 185,
    accelRate: 30,       // km/h per s (instant electric torque)
    brakeRate: 48,
    coastDrag: 10,
    maxRpm: 14000,
    idleRpm: 0,
    maxRange: 400,
    optimalTemp: 42,
    redlineTemp: 95,
    consumptionFactor: 0.0022 // % per km*effort
  },
  Petrol: {
    label: 'Petrol Sedan',
    maxSpeed: 205,
    accelRate: 23,
    brakeRate: 46,
    coastDrag: 12,
    maxRpm: 7200,
    idleRpm: 820,
    maxRange: 620,
    optimalTemp: 90,
    redlineTemp: 115,
    consumptionFactor: 0.0017
  },
  Diesel: {
    label: 'Diesel SUV',
    maxSpeed: 190,
    accelRate: 20,
    brakeRate: 44,
    coastDrag: 13,
    maxRpm: 5200,
    idleRpm: 720,
    maxRange: 760,
    optimalTemp: 92,
    redlineTemp: 112,
    consumptionFactor: 0.00135
  }
};

export function stepVehiclePhysics(state, inputs, dtRaw) {
  const dt = Math.min(Math.max(dtRaw, 0), 0.05);
  const { vehicle, environment, running } = state;
  const profile = VEHICLE_PROFILES[vehicle.vehicleType] || VEHICLE_PROFILES.EV;

  const isEmpty = vehicle.fuelOrBatteryLevel <= 0.1;
  const isCriticalHealth = vehicle.healthStatus === 'critical';

  // Grip multiplier from road & weather
  let grip = 1.0;
  if (environment.roadCondition === 'wet') grip = 0.84;
  else if (environment.roadCondition === 'slippery') grip = 0.56;
  else if (environment.roadCondition === 'damaged') grip = 0.78;
  else if (environment.roadCondition === 'blockage') grip = 0.82;
  if (environment.weather === 'storm') grip *= 0.78;
  else if (environment.weather === 'heavy_rain') grip *= 0.86;
  else if (environment.weather === 'light_rain') grip *= 0.94;

  // Steering angle smoothing (-1 to +1 representing full lock)
  const steerInput = (inputs.right ? 1 : 0) - (inputs.left ? 1 : 0) + (inputs.wheelDrag || 0);
  const clampedSteerInput = Math.max(-1, Math.min(1, steerInput));
  const targetSteer = clampedSteerInput;
  const steerResp = Math.abs(targetSteer) > 0.01 ? 6.5 : 8.5;
  const steeringAngle = vehicle.steeringAngle + (targetSteer - vehicle.steeringAngle) * Math.min(1, steerResp * dt);

  let speed = vehicle.speed;
  const throttle = inputs.throttle && running ? 1 : 0;
  const brake = inputs.brake && running ? 1 : 0;

  if (!running) {
    // Gradually slow to rest when paused/stopped
    speed = Math.max(0, speed - 30 * dt);
  } else {
    const canDrive = !isEmpty && !isCriticalHealth;

    if (vehicle.gear === 'D') {
      if (throttle && canDrive) {
        const powerFactor = vehicle.vehicleType === 'EV' ? 1.0 : Math.max(0.45, 1 - (speed / (profile.maxSpeed * 1.25)));
        speed += profile.accelRate * grip * powerFactor * dt;
      } else {
        speed = Math.max(0, speed - profile.coastDrag * dt);
      }
      if (brake) {
        speed = Math.max(0, speed - profile.brakeRate * grip * dt);
      }
      speed = Math.min(speed, isCriticalHealth ? 35 : profile.maxSpeed);
    } else if (vehicle.gear === 'R') {
      if (throttle && canDrive) {
        speed += profile.accelRate * 0.45 * grip * dt;
      } else {
        speed = Math.max(0, speed - profile.coastDrag * 1.3 * dt);
      }
      if (brake) {
        speed = Math.max(0, speed - profile.brakeRate * grip * dt);
      }
      speed = Math.min(speed, 38);
    } else {
      // Neutral — engine revs free, car coasts down
      speed = Math.max(0, speed - profile.coastDrag * dt);
      if (brake) {
        speed = Math.max(0, speed - profile.brakeRate * grip * dt);
      }
    }
  }

  // Automatic gear ratio / RPM calculation
  let rpm = profile.idleRpm;
  if (vehicle.vehicleType === 'EV') {
    rpm = (speed / profile.maxSpeed) * profile.maxRpm;
    if (vehicle.gear === 'N' && throttle && running) rpm = 1800;
  } else {
    if (vehicle.gear === 'N') {
      const targetNeutralRpm = throttle && running ? profile.maxRpm * 0.72 : profile.idleRpm;
      rpm = vehicle.rpm + (targetNeutralRpm - vehicle.rpm) * Math.min(1, 5.5 * dt);
    } else if (vehicle.gear === 'R') {
      rpm = profile.idleRpm + (speed / 38) * (profile.maxRpm * 0.55);
    } else {
      // Simulated 6-speed automatic gear bands
      const bandSize = profile.maxSpeed / 6;
      const speedInBand = speed % bandSize;
      const bandRatio = speed < 5 ? speed / 5 : 0.35 + (speedInBand / bandSize) * 0.55;
      rpm = Math.min(profile.maxRpm, profile.idleRpm + bandRatio * (profile.maxRpm - profile.idleRpm) + (throttle ? 480 : 0));
    }
  }

  // Distance traveled (km)
  const distKm = (speed / 3600) * dt;
  const odometerKm = vehicle.odometerKm + distKm;

  // Lateral lane position (-2.2 to +2.2m)
  const laneSensitivity = (speed / 80) * (vehicle.gear === 'R' ? -1 : 1) * grip;
  let laneOffset = vehicle.laneOffset + steeringAngle * 2.8 * laneSensitivity * dt;
  laneOffset = Math.max(-2.6, Math.min(2.6, laneOffset));

  // Fuel / EV battery drain
  const drainRate = (throttle && running && vehicle.gear !== 'N' ? 1.8 : 0.15) * (1 + speed / 120);
  const fuelDrain = distKm * profile.consumptionFactor * 100 * drainRate;
  const fuelOrBatteryLevel = Math.max(0, vehicle.fuelOrBatteryLevel - (running ? fuelDrain : 0));
  const range = Math.round((fuelOrBatteryLevel / 100) * profile.maxRange);

  // Instantaneous energy / fuel consumption indicator
  const energyConsumption = vehicle.vehicleType === 'EV'
    ? Number((throttle && running ? 11 + (speed / 12) + (environment.weather === 'storm' ? 3 : 0) : speed > 5 ? -4.2 : 0.4).toFixed(1)) // kWh/100km (regen negative!)
    : Number((throttle && running ? 6.5 + (speed / 16) : speed > 5 ? 1.4 : 0.7).toFixed(1)); // L/100km

  // Motor status for EV
  const motorStatus = vehicle.vehicleType !== 'EV'
    ? 'ICE'
    : isEmpty
      ? 'DEPLETED'
      : isCriticalHealth
        ? 'FAULT'
        : !running
          ? 'STANDBY'
          : throttle
            ? 'DRIVE'
            : speed > 5
              ? 'REGEN'
              : 'READY';

  // Engine temperature drifts gently toward optimal unless user forced overheat
  let engineTemp = vehicle.engineTemp;
  if (!state.tempOverridden) {
    const loadHeat = (speed / profile.maxSpeed) * 8 + (throttle ? 3 : 0);
    const targetTemp = Math.min(profile.redlineTemp - 5, profile.optimalTemp + loadHeat);
    engineTemp += (targetTemp - engineTemp) * Math.min(1, 0.08 * dt);
  }

  return {
    steeringAngle,
    speed,
    rpm: Math.round(Math.max(0, rpm)),
    throttle,
    brake,
    laneOffset,
    odometerKm,
    fuelOrBatteryLevel,
    range,
    maxRange: profile.maxRange,
    energyConsumption,
    motorStatus,
    engineTemp: Math.round(engineTemp * 10) / 10
  };
}


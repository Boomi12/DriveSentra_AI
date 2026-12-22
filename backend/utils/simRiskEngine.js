/**
 * Composite risk scoring engine for real-time 3D cockpit telemetry.
 * Produces a 0-100 risk score, tier ('Low' | 'Medium' | 'High' | 'Critical'),
 * and human-readable risk factor explanations.
 */
export function computeSimRisk({ vehicle = {}, environment = {}, driver = {}, emergencySosActive = false }) {
  let score = 10;
  const factors = [];

  const speed = Number(vehicle.speed ?? 0);
  const fuelOrBat = Number(vehicle.fuelOrBatteryLevel ?? 85);
  const engineTemp = Number(vehicle.engineTemp ?? 88);
  const healthStatus = (vehicle.healthStatus || 'good').toLowerCase();
  const vehicleType = vehicle.vehicleType || 'EV';

  const weather = (environment.weather || 'clear').toLowerCase();
  const rainIntensity = Number(environment.rainIntensity ?? 0);
  const fogDensity = Number(environment.fogDensity ?? 0);
  const visibility = Number(environment.visibility ?? 100);
  const traffic = (environment.traffic || 'low').toLowerCase();
  const roadCondition = (environment.roadCondition || 'dry').toLowerCase();
  const lighting = (environment.lighting || 'day').toLowerCase();
  const headlightsOn = Boolean(vehicle.headlightsOn);

  const fatigueLevel = Number(driver.fatigueLevel ?? 15);
  const distractionStatus = (driver.distractionStatus || 'focused').toLowerCase();

  // Speed risk
  if (speed > 130) {
    score += 22;
    factors.push(`Excessive speed (${Math.round(speed)} km/h)`);
  } else if (speed > 100) {
    score += 10;
    factors.push(`High highway speed (${Math.round(speed)} km/h)`);
  }

  // Fuel / EV battery risk
  if (fuelOrBat <= 10) {
    score += 30;
    factors.push(vehicleType === 'EV' ? `Critical EV battery (${Math.round(fuelOrBat)}%)` : `Critical fuel level (${Math.round(fuelOrBat)}%)`);
  } else if (fuelOrBat <= 20) {
    score += 18;
    factors.push(vehicleType === 'EV' ? `Low EV battery (${Math.round(fuelOrBat)}%)` : `Low fuel warning (${Math.round(fuelOrBat)}%)`);
  } else if (fuelOrBat <= 30) {
    score += 6;
    factors.push(`Reserve range approaching (${Math.round(fuelOrBat)}%)`);
  }

  // Engine temperature / health risk
  if (engineTemp >= 110) {
    score += 22;
    factors.push(`Overheating engine/motor (${Math.round(engineTemp)}°C)`);
  } else if (engineTemp >= 100) {
    score += 10;
    factors.push(`Elevated engine temperature (${Math.round(engineTemp)}°C)`);
  }

  if (healthStatus === 'critical') {
    score += 30;
    factors.push('Critical vehicle health fault');
  } else if (healthStatus === 'warning') {
    score += 12;
    factors.push('Vehicle maintenance warning active');
  }

  // Weather & precipitation risk
  if (weather === 'storm') {
    score += 28;
    factors.push('Severe storm & hydroplaning hazard');
  } else if (weather === 'heavy_rain') {
    score += 20;
    factors.push(`Heavy rain (${Math.round(rainIntensity)}% intensity)`);
  } else if (weather === 'light_rain') {
    score += 10;
    factors.push('Wet visibility from light rain');
  } else if (weather === 'cloudy') {
    score += 3;
  }

  // Fog & visibility risk
  if (fogDensity >= 70 || visibility <= 30) {
    score += 24;
    factors.push(`Dense fog alert (visibility ${Math.round(visibility)}%)`);
  } else if (fogDensity >= 35 || visibility <= 65) {
    score += 12;
    factors.push(`Reduced visibility (${Math.round(visibility)}%)`);
  }

  // Traffic risk
  if (traffic === 'congested') {
    score += 16;
    factors.push('Traffic congestion / stop-and-go risk');
  } else if (traffic === 'heavy') {
    score += 10;
    factors.push('Heavy traffic density');
  } else if (traffic === 'moderate') {
    score += 4;
  }

  // Road condition risk
  if (roadCondition === 'blockage') {
    score += 26;
    factors.push('Road blockage hazard ahead');
  } else if (roadCondition === 'slippery') {
    score += 20;
    factors.push('Slippery road surface — low traction');
  } else if (roadCondition === 'damaged') {
    score += 15;
    factors.push('Damaged road surface detected');
  } else if (roadCondition === 'wet') {
    score += 8;
    factors.push('Wet road surface');
  }

  // Lighting & headlights
  if (lighting === 'night' && !headlightsOn && speed > 10) {
    score += 22;
    factors.push('Night driving without headlights');
  } else if (lighting === 'night') {
    score += 6;
    factors.push('Night driving conditions');
  }

  // Driver state
  if (fatigueLevel > 75) {
    score += 25;
    factors.push(`Critical driver fatigue (${Math.round(fatigueLevel)}%)`);
  } else if (fatigueLevel > 45) {
    score += 12;
    factors.push(`Elevated driver fatigue (${Math.round(fatigueLevel)}%)`);
  }

  if (distractionStatus === 'distracted') {
    score += 16;
    factors.push('Driver distraction detected');
  }

  // Combined speed + adverse condition multiplier
  if (speed > 75 && (weather === 'storm' || weather === 'heavy_rain' || roadCondition === 'slippery' || visibility <= 40)) {
    score += 12;
    factors.push('Unsafe speed for current weather/road conditions');
  }

  if (emergencySosActive) {
    score = 100;
    factors.unshift('SIMULATED SOS DISTRESS TRIGGERED (no external dispatch)');
  }

  score = Math.min(100, Math.max(0, Math.round(score)));

  let level = 'Low';
  if (score >= 80) level = 'Critical';
  else if (score >= 60) level = 'High';
  else if (score >= 35) level = 'Medium';

  return {
    score,
    level,
    factors: factors.length > 0 ? factors : ['Nominal driving conditions']
  };
}


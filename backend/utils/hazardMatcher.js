/**
 * RoadAhead Hazard Matching Engine
 * --------------------------------
 * Matches active, non-expired road hazards against approaching vehicles using:
 *  1. Haversine great-circle distance (default max 5 km, configurable)
 *  2. Forward-cone bearing check (hazard must be ahead of the vehicle)
 *  3. Direction-of-travel alignment (opposite-direction vehicles rejected)
 *  4. Lateral cross-track corridor check (reduces false alerts on parallel/nearby roads)
 *
 * NOTE: When full Google Maps road-snapping geometry is unavailable, this engine
 * explicitly tags results as `matchMode: 'directional-corridor-fallback'` and does
 * not claim straight-line proximity proves two vehicles share the exact same road.
 */

const EARTH_RADIUS_KM = 6371;
const toRad = (deg) => (deg * Math.PI) / 180;
const toDeg = (rad) => (rad * 180) / Math.PI;

export function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

/** Forward azimuth bearing in degrees [0, 360) from point 1 to point 2 */
export function bearingDegrees(lat1, lng1, lat2, lng2) {
  const y = Math.sin(toRad(lng2 - lng1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lng2 - lng1));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/** Smallest angular difference in degrees [0, 180] */
export function angleDiffDegrees(a, b) {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

/** Tailored alert copy and recommendations per hazard type */
export function buildHazardAdvisory(type) {
  const map = {
    'Heavy Fog': {
      headline: 'HEAVY FOG AHEAD!',
      message: 'Visibility is very low on your route.',
      recommendations: [
        'Reduce speed immediately.',
        'Maintain a safe following distance.',
        'Switch on fog lights / low-beam headlights.'
      ]
    },
    'Low Visibility': {
      headline: 'LOW VISIBILITY AHEAD!',
      message: 'Reduced visibility reported ahead on your route.',
      recommendations: [
        'Slow down and avoid overtaking.',
        'Increase following distance.',
        'Use low-beam headlights.'
      ]
    },
    'Heavy Rain': {
      headline: 'HEAVY RAIN AHEAD!',
      message: 'Heavy rainfall and wet road conditions ahead.',
      recommendations: [
        'Reduce speed to avoid hydroplaning.',
        'Keep windshield wipers active.',
        'Maintain extra braking distance.'
      ]
    },
    'Accident': {
      headline: 'ACCIDENT AHEAD!',
      message: 'A traffic accident has been reported ahead.',
      recommendations: [
        'Slow down and prepare to stop.',
        'Watch for emergency vehicles and debris.',
        'Consider an alternate route if possible.'
      ]
    },
    'Slippery Road': {
      headline: 'SLIPPERY ROAD AHEAD!',
      message: 'Low traction surface reported ahead.',
      recommendations: [
        'Avoid sudden braking or sharp turns.',
        'Reduce speed smoothly.',
        'Maintain a wide following gap.'
      ]
    },
    'Road Blockage': {
      headline: 'ROAD BLOCKAGE AHEAD!',
      message: 'Road obstruction or blockage reported ahead.',
      recommendations: [
        'Reduce speed and watch for stopped traffic.',
        'Prepare to merge or reroute safely.'
      ]
    },
    'Fallen Tree': {
      headline: 'FALLEN TREE AHEAD!',
      message: 'A fallen tree may be obstructing lanes ahead.',
      recommendations: [
        'Approach with extreme caution.',
        'Be ready to brake or detour safely.'
      ]
    },
    'Other': {
      headline: 'ROAD HAZARD AHEAD!',
      message: 'A road hazard has been reported ahead on your route.',
      recommendations: [
        'Stay alert and reduce speed.',
        'Maintain a safe following distance.'
      ]
    }
  };

  return map[type] || map['Other'];
}

/**
 * Evaluate whether a single active hazard matches an approaching vehicle.
 * Returns { matched: boolean, distanceKm, bearingToHazard, crossTrackKm, reason, matchMode }.
 */
export function evaluateHazardMatch(vehicle, hazard, options = {}) {
  const alertRangeKm = Number(options.alertRangeKm ?? 5);
  const forwardConeDeg = Number(options.forwardConeDeg ?? 45);
  const directionToleranceDeg = Number(options.directionToleranceDeg ?? 50);
  const maxCrossTrackKm = Number(options.maxCrossTrackKm ?? 0.45);
  const now = options.now ? new Date(options.now) : new Date();

  // 1. Active & non-expired check
  if (!hazard || hazard.status !== 'Active') {
    return { matched: false, reason: 'hazard_inactive' };
  }
  if (hazard.expiresAt && new Date(hazard.expiresAt) <= now) {
    return { matched: false, reason: 'hazard_expired' };
  }

  // 2. Skip alerting the reporting driver about their own report
  if (
    vehicle.userId &&
    hazard.reportedBy &&
    String(vehicle.userId) === String(hazard.reportedBy)
  ) {
    return { matched: false, reason: 'self_report' };
  }

  // 3. Valid GPS check
  if (
    typeof vehicle.latitude !== 'number' ||
    typeof vehicle.longitude !== 'number' ||
    typeof hazard.latitude !== 'number' ||
    typeof hazard.longitude !== 'number'
  ) {
    return { matched: false, reason: 'missing_coordinates' };
  }

  // 4. Distance check (within configured range, default 5 km)
  const distanceKm = haversineDistanceKm(
    vehicle.latitude,
    vehicle.longitude,
    hazard.latitude,
    hazard.longitude
  );
  if (distanceKm > alertRangeKm) {
    return { matched: false, distanceKm, reason: 'out_of_range' };
  }

  // 5. Require valid heading to prevent naive circular-radius alerts
  const hasVehicleHeading =
    typeof vehicle.heading === 'number' && !Number.isNaN(vehicle.heading);
  if (!hasVehicleHeading) {
    return { matched: false, distanceKm, reason: 'missing_vehicle_heading' };
  }

  // 6. Ahead check: bearing from vehicle -> hazard must be inside forward cone
  const bearingToHazard = bearingDegrees(
    vehicle.latitude,
    vehicle.longitude,
    hazard.latitude,
    hazard.longitude
  );
  const aheadDiff = angleDiffDegrees(vehicle.heading, bearingToHazard);
  if (aheadDiff > forwardConeDeg) {
    return { matched: false, distanceKm, bearingToHazard, aheadDiff, reason: 'not_ahead' };
  }

  // 7. Opposite-direction check (if reporting vehicle recorded a heading)
  const hasHazardHeading =
    typeof hazard.heading === 'number' && !Number.isNaN(hazard.heading);
  if (hasHazardHeading) {
    const dirDiff = angleDiffDegrees(vehicle.heading, hazard.heading);
    if (dirDiff > directionToleranceDeg) {
      return { matched: false, distanceKm, bearingToHazard, dirDiff, reason: 'opposite_or_crossing_direction' };
    }
  }

  // 8. Cross-track corridor check (helps filter vehicles on nearby separate/parallel roads)
  const crossTrackKm = Math.abs(Math.sin(toRad(aheadDiff)) * distanceKm);
  if (crossTrackKm > maxCrossTrackKm) {
    return { matched: false, distanceKm, bearingToHazard, crossTrackKm, reason: 'off_corridor' };
  }

  return {
    matched: true,
    distanceKm: Math.round(distanceKm * 100) / 100,
    bearingToHazard: Math.round(bearingToHazard),
    crossTrackKm: Math.round(crossTrackKm * 1000) / 1000,
    matchMode: 'directional-corridor-fallback',
    reason: 'matched'
  };
}


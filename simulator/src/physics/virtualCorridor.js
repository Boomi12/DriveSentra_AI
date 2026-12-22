/**
 * Deterministic Virtual Highway Coordinate Mapper
 * -----------------------------------------------
 * Converts the 3D simulator's local highway position into consistent geographic
 * coordinates (WGS-84 decimal degrees) so two simulator tabs sharing the same
 * `simulationSessionId` can test real-time RoadAhead V2V matching without
 * random coordinates or real-world GPS.
 *
 * Corridor geometry:
 *  - Origin (0.0 km, center lane): latitude 12.90000° N, longitude 77.59460° E
 *  - Travel axis: strictly Northbound (heading 0°) in Drive/Neutral,
 *                 Southbound (heading 180°) in Reverse.
 *  - Longitudinal scale: 1° latitude  = 111.32 km
 *  - Lateral scale:      1° longitude = 111.32 * cos(latitude) km
 *  - Inputs:
 *      startOffsetKm : starting km marker along the highway (e.g., 0 km vs 5 km)
 *      odometerKm    : cumulative driven distance (km)
 *      laneOffsetM   : lateral offset from center lane (meters, -2.6 to +2.6 m)
 *      gear          : 'D' | 'N' | 'R'
 */

export const VIRTUAL_ORIGIN_LAT = 12.9;
export const VIRTUAL_ORIGIN_LNG = 77.5946;
const KM_PER_DEG_LAT = 111.32;

export function computeVirtualPosition({
  startOffsetKm = 0,
  odometerKm = 0,
  laneOffsetM = 0,
  gear = 'D',
  headingOverride = null
}) {
  const dirSign = gear === 'R' ? -1 : 1;
  const highwayKm = Number(startOffsetKm || 0) + Number(odometerKm || 0) * dirSign;

  const latitude = VIRTUAL_ORIGIN_LAT + highwayKm / KM_PER_DEG_LAT;
  const kmPerDegLng = KM_PER_DEG_LAT * Math.cos((latitude * Math.PI) / 180);
  const longitude = VIRTUAL_ORIGIN_LNG + Number(laneOffsetM || 0) / 1000 / kmPerDegLng;

  const heading =
    headingOverride === 0 || headingOverride === 180
      ? headingOverride
      : gear === 'R'
        ? 180
        : 0;

  return {
    latitude: Math.round(latitude * 1e6) / 1e6,
    longitude: Math.round(longitude * 1e6) / 1e6,
    highwayKm: Math.round(highwayKm * 1000) / 1000,
    heading
  };
}


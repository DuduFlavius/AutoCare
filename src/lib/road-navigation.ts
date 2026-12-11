import { segmentMeters, type GPSFix } from './gps-tracking';

export type Coordinate = { latitude: number; longitude: number };
export type Turn = { type: string; modifier?: string; exit?: number; location: [number, number] };
export type RoadLane = { indications: string[]; valid: boolean };
export type RoadStep = {
  name: string;
  destinations?: string;
  exits?: string;
  ref?: string;
  distance: number;
  duration: number;
  maneuver: Turn;
  geometry: { coordinates: [number, number][] };
  intersections?: { lanes?: RoadLane[] }[];
};
export type DrivingRoute = { distance: number; duration: number; geometry: { coordinates: [number, number][] }; legs: { steps: RoadStep[] }[] };
type Segment = { start: [number, number]; end: [number, number]; longitudeDelta: number; latitudeMetres: number; key: string; fraction: number; share: number };
const METRES_PER_DEGREE = 111195;
const radians = Math.PI / 180;
const angularDistance = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
const clamp = (value: number) => Math.max(0, Math.min(1, value));

function indexRoute(route: DrivingRoute) {
  let distanceAfter = 0;
  let durationAfter = 0;
  return route.legs.flatMap(leg => leg.steps).reverse().map(step => {
    let length = 0;
    const entries = step.geometry.coordinates.slice(1).map((end, index) => {
      const start = step.geometry.coordinates[index];
      const segmentLength = segmentMeters({ latitude: start[1], longitude: start[0] }, { latitude: end[1], longitude: end[0] });
      const entry = { start, end, before: length, length: segmentLength };
      length += segmentLength;
      return entry;
    });
    const segments: Segment[] = entries.filter(entry => entry.length > 0).map(entry => ({
      start: entry.start, end: entry.end, longitudeDelta: entry.end[0] - entry.start[0],
      latitudeMetres: (entry.end[1] - entry.start[1]) * METRES_PER_DEGREE,
      key: entry.start.join(',') + ':' + entry.end.join(','), fraction: entry.before / length, share: entry.length / length,
    }));
    const blocks = [];
    for (let first = 0; first < segments.length; first += 32) {
      const end = Math.min(segments.length, first + 32);
      let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
      for (let index = first; index < end; index++) {
        const {start, end: finish} = segments[index];
        west = Math.min(west, start[0], finish[0]);
        east = Math.max(east, start[0], finish[0]);
        south = Math.min(south, start[1], finish[1]);
        north = Math.max(north, start[1], finish[1]);
      }
      blocks.push({first, end, west, east, south, north});
    }
    const indexed = { step, segments, blocks, distanceAfter, durationAfter };
    distanceAfter += step.distance;
    durationAfter += step.duration;
    return indexed;
  }).reverse();
}

const routeIndices = new WeakMap<DrivingRoute, ReturnType<typeof indexRoute>>();

export function navigationProgress(route: DrivingRoute, position: Coordinate, fromStep = 0, course?: Pick<GPSFix, 'speed' | 'heading'>) {
  let steps = routeIndices.get(route);
  if (!steps) {
    steps = indexRoute(route);
    routeIndices.set(route, steps);
  }
  const longitudeScale = METRES_PER_DEGREE * Math.cos(position.latitude * radians);
  const heading = (course?.speed ?? 0) >= 2 && course?.heading != null && course.heading >= 0 && course.heading < 360 ? course.heading : null;
  let bestScore = Infinity;
  let nearestSquared = Infinity;
  const closest = { gap: Infinity, index: fromStep, segment: -1, segmentKey: undefined as string | undefined, fraction: 0, coordinate: position, bearing: 0 };
  const limit = course ? Math.min(steps.length, fromStep + 6) : steps.length;
  for (let index = fromStep; index < limit; index++) {
    const {segments, blocks} = steps[index];
    const stepPenalty = course ? (index - fromStep) * 2 : 0;
    for (const block of blocks) {
      const eastward = Math.max(block.west - position.longitude, position.longitude - block.east, 0) * longitudeScale;
      const northward = Math.max(block.south - position.latitude, position.latitude - block.north, 0) * METRES_PER_DEGREE;
      const lowerBound = eastward * eastward + northward * northward;
      const threshold = Math.max(0, bestScore - stepPenalty - 3);
      // A block can be skipped only if it cannot improve either distance or the heading-aware match.
      if (lowerBound > nearestSquared && lowerBound > threshold * threshold) continue;
      for (let segment = block.first; segment < block.end; segment++) {
        const { start, longitudeDelta, latitudeMetres: dy, key, fraction, share } = segments[segment];
        const x = (start[0] - position.longitude) * longitudeScale;
        const y = (start[1] - position.latitude) * METRES_PER_DEGREE;
        const dx = longitudeDelta * longitudeScale;
        const denominator = dx * dx + dy * dy;
        if (!denominator) continue;
        const ratio = clamp(-(x * dx + y * dy) / denominator);
        const east = x + ratio * dx;
        const north = y + ratio * dy;
        const gapSquared = east * east + north * north;
        nearestSquared = Math.min(nearestSquared, gapSquared);
        // Direction penalty can only increase the score. Most road segments cannot win.
        const threshold = bestScore - stepPenalty - 3;
        if (threshold <= 0 || gapSquared >= threshold * threshold) continue;
        const gap = Math.sqrt(gapSquared);
        const bearing = (Math.atan2(dx, dy) / radians + 360) % 360;
        const directionPenalty = heading === null ? 0 : Math.min(24, angularDistance(bearing, heading) * .18);
        const score = gap + directionPenalty + stepPenalty;
        if (score + 3 >= bestScore) continue;
        bestScore = score;
        Object.assign(closest, {
          gap, index, segment, bearing, segmentKey: key, fraction: fraction + ratio * share,
          coordinate: { latitude: start[1] + ratio * dy / METRES_PER_DEGREE, longitude: start[0] + ratio * longitudeDelta },
        });
      }
    }
  }
  const current = steps[closest.index];
  const untilTurn = (current?.step.distance ?? 0) * (1 - closest.fraction);
  return {
    ...closest, nearestGap: Math.sqrt(nearestSquared), untilTurn, next: steps[closest.index + 1]?.step, following: steps[closest.index + 2]?.step,
    distance: untilTurn + (current?.distanceAfter ?? 0),
    seconds: (current?.step.duration ?? 0) * (1 - closest.fraction) + (current?.durationAfter ?? 0),
  };
}

export type RouteCameraMatch = { route: DrivingRoute; index: number; segment: number; coordinate: Coordinate };

/** A short, forward path between two trusted matches, for drawing the marker only. */
export function routeCameraPath(from: GPSFix, to: GPSFix, previous: RouteCameraMatch | undefined, next: RouteCameraMatch | undefined) {
  if (!previous || !next || previous.route !== next.route || to.breakBefore ||
      to.timestamp <= from.timestamp || to.timestamp - from.timestamp > 5000 ||
      segmentMeters(from, previous.coordinate) > 3 || segmentMeters(to, next.coordinate) > 3 ||
      next.index < previous.index || next.index > previous.index + 1 ||
      (next.index === previous.index && next.segment <= previous.segment)) return null;
  const indexed = routeIndices.get(next.route);
  const first = indexed?.[previous.index]?.segments;
  const last = indexed?.[next.index]?.segments;
  if (!first?.[previous.segment] || !last?.[next.segment]) return null;

  const middle = next.index === previous.index
    ? first.slice(previous.segment, next.segment).map(segment => segment.end)
    : [...first.slice(previous.segment).map(segment => segment.end),
       last[0].start, ...last.slice(0, next.segment).map(segment => segment.end)];
  if (middle.length > 24) return null;
  if (next.index !== previous.index) {
    const [lon,lat] = first.at(-1)!.end;
    const [nextLon,nextLat] = last[0].start;
    if (segmentMeters({ longitude: lon, latitude: lat }, { longitude: nextLon, latitude: nextLat }) > 3) return null;
  }

  const path = [[from.longitude, from.latitude], ...middle, [to.longitude, to.latitude]];
  let length = 0;
  for (let i = 1; i < path.length; i++) {
    const [lon, lat] = path[i - 1];
    const [nextLon, nextLat] = path[i];
    length += segmentMeters({ longitude: lon, latitude: lat }, { longitude: nextLon, latitude: nextLat });
  }
  const direct = segmentMeters(from, to);
  const speed = Math.max(from.speed ?? 0, to.speed ?? 0);
  return length <= Math.min(150, direct * 1.8 + 5, speed * (to.timestamp - from.timestamp) / 1000 * 1.7 + 12) ? path : null;
}

export function routePlanningFix(fix: GPSFix | null, now: number, maxAge = 20000, maxAccuracy = 500): fix is GPSFix {
  return !!fix && Number.isFinite(fix.timestamp) && fix.timestamp <= now + 1500 && now - fix.timestamp <= maxAge &&
    Number.isFinite(fix.accuracy) && fix.accuracy > 0 && fix.accuracy <= maxAccuracy &&
    Number.isFinite(fix.latitude) && Math.abs(fix.latitude) <= 85 &&
    Number.isFinite(fix.longitude) && Math.abs(fix.longitude) <= 180;
}

export function guidanceFix(fix: GPSFix | null, now: number): fix is GPSFix {
  return routePlanningFix(fix,now,8000,50);
}

export const initialGuidanceObservation = { timestamp: 0, offRouteFixes: 0, offRouteSince: 0, arrivalFixes: 0 };
export function observeGuidance(
  previous: typeof initialGuidanceObservation, fix: GPSFix, match: Pick<ReturnType<typeof navigationProgress>, 'nearestGap' | 'distance' | 'gap'>, destination: Coordinate,
) {
  if (fix.timestamp <= previous.timestamp) return previous;
  const sameSequence = !fix.breakBefore && fix.timestamp - previous.timestamp <= 6000;
  const offRoute = match.nearestGap > Math.max(55, fix.accuracy * 2);
  const nearEnd = match.distance <= 35 && match.gap <= 25 && fix.accuracy <= 25 && segmentMeters(fix, destination) <= 40;
  return {
    timestamp: fix.timestamp,
    offRouteFixes: offRoute ? (sameSequence ? previous.offRouteFixes : 0) + 1 : 0,
    offRouteSince: offRoute ? (sameSequence && previous.offRouteSince || fix.timestamp) : 0,
    arrivalFixes: nearEnd ? (sameSequence ? previous.arrivalFixes : 0) + 1 : 0,
  };
}

export function rerouteDue(observation: typeof initialGuidanceObservation, now: number, previousAttempt: number, online: boolean, pending: boolean) {
  return online && !pending && observation.offRouteFixes >= 3 &&
    observation.timestamp - observation.offRouteSince >= 3500 && now - previousAttempt >= 30000;
}

export function maneuverVoiceStage(distance: number, gap: number, speed: number | null) {
  if (!Number.isFinite(distance) || distance < 0 || !Number.isFinite(gap) || gap > 45 || gap < 0)
    return null;
  const metresPerSecond = Number.isFinite(speed) ? Math.max(0, speed ?? 0) : 0;
  const immediate = Math.max(35, Math.min(115, metresPerSecond * 4));
  const advance = Math.max(110, Math.min(300, metresPerSecond * 14));
  return distance <= immediate ? 'immediate' : distance <= advance ? 'advance' : null;
}

/** Adjust the presentation only. Deviation detection and trip recording use the raw fix. */
export function routeDisplayFix<T extends Coordinate & { accuracy: number; speed?: number | null; heading?: number | null }>(
  fix: T, match: ReturnType<typeof navigationProgress>, currentStep: number,
): T {
  if (!Number.isFinite(fix.accuracy) || fix.accuracy <= 0 || fix.accuracy > 25 ||
      (fix.speed ?? 0) < 2 || fix.heading == null || !Number.isFinite(fix.heading) ||
      fix.heading < 0 || fix.heading >= 360 || match.index > currentStep + 1 ||
      match.gap > Math.min(12, fix.accuracy) || angularDistance(match.bearing, fix.heading) > 30) return fix;
  return { ...fix, ...match.coordinate };
}

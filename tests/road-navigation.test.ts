import assert from 'node:assert/strict';
import { test } from 'node:test';
import { maneuverVoiceStage, navigationProgress, routeCameraPath, routeDisplayFix, type DrivingRoute, type RoadStep } from '../src/lib/road-navigation';
import { findRoadDestinations } from '../src/lib/road-geocoding';
import { parseAutoPoints } from '../src/lib/auto-points';

const step = (start: [number, number], end: [number, number], type: string): RoadStep => ({
  name: type, distance: 1000, duration: 100, geometry: { coordinates: [start, end] },
  maneuver: { type, location: start },
});
const route: DrivingRoute = {
  distance: 2000, duration: 200, geometry: { coordinates: [[21, 45], [21.02, 45], [21.02, 45.01]] },
  legs: [{ steps: [step([21, 45], [21.02, 45], 'depart'), step([21.02, 45], [21.02, 45.01], 'turn')] }],
};

test('navigation projects onto the road, estimates remaining travel and finds the upcoming turn', () => {
  const progress = navigationProgress(route, { longitude: 21.01, latitude: 45 });
  assert.equal(progress.index, 0);
  assert.equal(progress.next?.maneuver.type, 'turn');
  assert.equal(Math.round(progress.untilTurn), 500);
  assert.equal(Math.round(progress.distance), 1500);
  assert.equal(Math.round(progress.seconds), 150);
});

test('navigation detects GPS points away from the remaining route and does not return to a passed step', () => {
  assert.ok(navigationProgress(route, { longitude: 21.01, latitude: 45.02 }).gap > 1000);
  assert.equal(navigationProgress(route, { longitude: 21.01, latitude: 45 }, 1).index, 1);
});

test('POI data includes real provider details and rejects unsafe phone links', () => {
  const [valid, invalid] = parseAutoPoints({ elements: [
    { id: 12, type: 'node', lat: 45, lon: 21, tags: { brand: 'Test', 'addr:street': 'Strada Test', 'addr:housenumber': '7', 'addr:city': 'Timișoara', phone: '+40 701 234 567', opening_hours: 'Mo-Fr 09:00-17:00' } },
    { id: 13, type: 'way', center: { lat: 45, lon: 21 }, tags: { phone: 'javascript:1234567' } },
  ] }, 'service');
  assert.equal(valid.address, 'Strada Test 7, Timișoara');
  assert.equal(valid.hours, 'Mo-Fr 09:00-17:00');
  assert.equal(valid.phone, '+40 701 234 567');
  assert.equal(invalid.phone, undefined);
});


test('destination search preserves branch names and addresses and removes duplicate pins', async context => {
  const shop = (longitude: number, street: string, housenumber: string) => ({
    geometry: { type: 'Point', coordinates: [longitude, 45.75] },
    properties: { name: 'Auchan', street, housenumber, city: 'Timișoara' },
  });
  const fetch = context.mock.method(globalThis, 'fetch', async () => Response.json({
    features: [shop(21.23, 'Calea Șagului', '100'), shop(21.23, 'Calea Șagului', '100'), shop(21.25, 'Calea Aradului', '56')],
  }));
  const options = await findRoadDestinations('Auchan', 45.75, 21.23);
  assert.deepEqual(options.map(option => [option.name, option.details]), [
    ['Auchan', 'Calea Șagului 100, Timișoara'],
    ['Auchan', 'Calea Aradului 56, Timișoara'],
  ]);
  assert.equal(options[0].distanceKm, 0);
  assert.ok(options[1].distanceKm > 1);
  assert.equal(fetch.mock.callCount(), 1);
});

test('route matching only adjusts a close, aligned fix for display', () => {
  const fix = { longitude: 21.01, latitude: 45.00007, accuracy: 10, speed: 12, heading: 90 };
  const match = navigationProgress(route, fix);
  assert.equal(routeDisplayFix(fix, match, 0).latitude, 45);
  assert.equal(fix.latitude, 45.00007);

  for (const reading of [{...fix, heading: 270}, {...fix, accuracy: 40}, {...fix, speed: 0}]) {
    assert.equal(routeDisplayFix(reading, match, 0), reading);
  }
  assert.equal(routeDisplayFix(fix, {...match, index: 3}, 0), fix);
  assert.equal(routeDisplayFix(fix, {...match, gap: 14}, 0), fix);
});


test('camera follows an actual 90-degree corner without cutting it, drawing extra distance or bridging GPS gaps', () => {
  const corner: DrivingRoute = {
    ...route,
    legs: [{ steps: [
      step([21,45], [21.001,45], 'depart'),
      step([21.001,45], [21.001,45.001], 'turn'),
    ] }],
  };
  const from = { longitude: 21.0009, latitude: 45, accuracy: 5, speed: 9, heading: 90, timestamp: 1000 };
  const to = { longitude: 21.001, latitude: 45.00007, accuracy: 5, speed: 9, heading: 0, timestamp: 3000 };
  const a = { ...navigationProgress(corner, from, 0, from), route: corner };
  const b = { ...navigationProgress(corner, to, 0, to), route: corner };
  const path = routeCameraPath(from, to, a, b);
  assert.deepEqual(path, [[21.0009,45],[21.001,45],[21.001,45],[21.001,45.00007]]);
  assert.equal(routeCameraPath(from, { ...to, breakBefore: true }, a, b), null);
  assert.equal(routeCameraPath(from, to, a, { ...b, route }), null);
  assert.equal(routeCameraPath(from, to, a, { ...b, index: 3 }), null);
  assert.equal(routeCameraPath({ ...from, latitude: 45.0001 }, to, a, b), null);
});

test('maneuver voice timings adapt to speed and reject unreliable road matches', () => {
  assert.equal(maneuverVoiceStage(240, 8, 24), 'advance');
  assert.equal(maneuverVoiceStage(240, 8, 4), null);
  assert.equal(maneuverVoiceStage(75, 8, 24), 'immediate');
  assert.equal(maneuverVoiceStage(75, 8, 4), 'advance');
  assert.equal(maneuverVoiceStage(30, 8, null), 'immediate');
  assert.equal(maneuverVoiceStage(30, 46, 12), null);
  assert.equal(maneuverVoiceStage(Number.NaN, 8, 12), null);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadRoadDestinations } from '../src/lib/road-navigation-server';

const payload = { features: [{
  geometry: { type: 'Point', coordinates: [21.2257, 45.7556] },
  properties: { name: 'Timișoara', type: 'city' },
}] };

test('Travel follows one slash-only geocoder redirect and preserves its search parameters', async (t) => {
  const calls: URL[] = [];
  t.mock.method(globalThis, 'fetch', async (input: URL) => {
    calls.push(input);
    return calls.length === 1
      ? new Response(null, { status: 308, headers: { location: input.pathname.endsWith('/') ? input.pathname.slice(0, -1) : input.pathname + '/' } })
      : Response.json(payload);
  });
  const result = await loadRoadDestinations(' Timișoara ', 45.7556, 21.2257);
  assert.equal(result[0].name, 'Timișoara');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].origin, calls[1].origin);
  assert.equal(calls[1].searchParams.get('q'), 'Timișoara');
  assert.equal(calls[1].searchParams.get('lat'), '45.76');
  assert.equal(calls[1].searchParams.get('lon'), '21.23');
});

test('Travel keeps search private when a redirect targets a different host', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async () =>
    new Response(null, { status: 302, headers: { location: 'https://example.invalid/api/' } }));
  await assert.rejects(loadRoadDestinations('Timișoara', 45.75, 21.22), { status: 503 });
  assert.equal(request.mock.callCount(), 1);
});

test('Travel distinguishes an empty successful result from provider unavailability', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({ features: [] }));
  assert.deepEqual(await loadRoadDestinations('Timișoara', 45.75, 21.22), []);
  request.mock.mockImplementation(async () => new Response(null, { status: 503 }));
  await assert.rejects(loadRoadDestinations('Timișoara', 45.75, 21.22), { status: 503 });
});

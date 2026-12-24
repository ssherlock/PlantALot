import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { identify, plantPayload, request } from '../src/lib/api.js';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

test('identification sends image and nullable coordinates in the legacy format', async () => {
  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url, options };
    return new Response(JSON.stringify({ suggestions: [] }));
  };
  await identify('token', { image: 'encoded', latitude: null, longitude: null });
  assert.equal(captured.url, '/api/identify_plant');
  assert.equal(captured.options.headers.Authorization, 'Bearer token');
  assert.deepEqual(JSON.parse(captured.options.body), { image: 'encoded', latitude: null, longitude: null });
});

test('identification result becomes a legacy save payload', () => {
  const result = {
    id: 8, sent: 0, latitude: null, longitude: 2,
    images: [{ url: 'https://example.test/plant.jpg' }],
    suggestions: [{ probability: 0.9, plant: { name: 'Fern', common_name: 'Fern', url: 'https://example.test/fern' } }]
  };
  assert.deepEqual(plantPayload(result, 10), {
    userId: '10', plantId: '8', plantName: 'Fern', imageUrl: 'https://example.test/plant.jpg',
    latitude: null, longitude: 2, plantInfoUrl: 'https://example.test/fern',
    dateTimeFound: '1970-01-01 00:00:00', commonName: 'Fern', probability: 0.9
  });
  assert.throws(() => plantPayload({ suggestions: [] }, 10), /incomplete/);
});

test('expired authenticated requests explain how to recover', async () => {
  globalThis.fetch = async () => new Response('{"msg":"expired"}', { status: 401 });
  await assert.rejects(request('/get_user_details', { token: 'token' }), /sign in again/i);
});

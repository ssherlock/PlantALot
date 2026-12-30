import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { identificationMatches, identify, onUnauthorized, plantPayload, request } from '../src/lib/api.js';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

test('identification sends image and explicit unavailable coordinates', async () => {
  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url, options };
    return new Response(JSON.stringify({ results: [] }));
  };
  await identify('token', { image: 'encoded', latitude: null, longitude: null });
  assert.equal(captured.url, '/api/identify_plant');
  assert.equal(captured.options.headers.Authorization, 'Bearer token');
  assert.deepEqual(JSON.parse(captured.options.body), { image: 'encoded', latitude: null, longitude: null });
});

test('identification sends finite coordinates', async () => {
  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url, options };
    return new Response(JSON.stringify({ results: [] }));
  };
  await identify('token', { image: 'encoded', latitude: 51.5, longitude: -0.12 });
  assert.deepEqual(JSON.parse(captured.options.body), { image: 'encoded', latitude: 51.5, longitude: -0.12 });
});

test('identification sends each selected plant part', async () => {
  for (const organ of ['leaf', 'flower', 'fruit', 'bark']) {
    let body;
    globalThis.fetch = async (url, options) => {
      body = JSON.parse(options.body);
      return new Response(JSON.stringify({ results: [] }));
    };
    await identify('token', { image: 'encoded', organ, latitude: null, longitude: null });
    assert.equal(body.organ, organ);
  }
});

test('identification rejects invalid plant parts before sending', () => {
  assert.throws(() => identify('token', { image: 'encoded', organ: 'stem' }), /valid plant part/);
});

test('Swagger identification results become complete add_plant payloads', () => {
  const result = {
    results: [{
      plantName: 'Dryopteris filix-mas',
      probability: 0.9,
      commonNames: ['Male fern'],
      gbifId: '5275933'
    }]
  };
  const item = {
    id: 'capture-123',
    image: 'encoded-image',
    latitude: 51.5,
    longitude: -0.12
  };
  const payload = plantPayload(result, 10, item);
  assert.equal(payload.userId, '10');
  assert.equal(payload.plantId, 'capture-123');
  assert.equal(payload.image, 'data:image/jpeg;base64,encoded-image');
  assert.equal(payload.latitude, 51.5);
  assert.equal(payload.longitude, -0.12);
  assert.equal(payload.plantName, 'Dryopteris filix-mas');
  assert.equal(payload.commonName, 'Male fern');
  assert.equal(payload.probability, 0.9);
  assert.equal(payload.plantInfoUrl, null);
  assert.match(payload.dateTimeFound, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  assert.throws(() => plantPayload({ results: [] }, 10, item), /incomplete/);
});

test('identification matches are complete and ranked by probability', () => {
  const match = (plantName, probability) => ({ plantName, probability, commonNames: [] });
  const matches = identificationMatches({ results: [match('Low', 0.1), { plantName: 'Broken' }, match('High', 0.8)] });
  assert.deepEqual(matches.map((m) => m.plantName), ['High', 'Low']);
  assert.throws(() => identificationMatches({ results: [] }), /incomplete/);
});

test('a rejected token is reported so the session can be cleared', async () => {
  let rejected;
  onUnauthorized((token) => { rejected = token; });
  globalThis.fetch = async () => new Response('{}', { status: 401 });
  await assert.rejects(request('/get_user_details', { token: 'old-token' }));
  assert.equal(rejected, 'old-token');
  onUnauthorized(() => {});
});

test('expired authenticated requests explain how to recover', async () => {
  globalThis.fetch = async () => new Response('{"msg":"expired"}', { status: 401 });
  await assert.rejects(request('/get_user_details', { token: 'token' }), /sign in again/i);
});

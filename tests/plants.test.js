import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadUserPlants, newestFirst } from '../src/lib/plants.js';

test('another user\'s plants are requested by base64 ID and stripped of location', async (t) => {
  let requested;
  t.mock.method(globalThis, 'fetch', async (url) => {
    requested = url;
    return new Response(JSON.stringify([{
      plantName: 'Bellis perennis', commonName: 'Daisy', dateTimeFound: '2026-01-01T12:00:00',
      latitude: '51.5', longitude: '-0.12', image: 'data:image/jpeg;base64,abc', imageUrl: null
    }]));
  });
  const plants = await loadUserPlants('token', 11);
  assert.equal(requested, '/api/get_user_plants?userId=MTE%3D');
  assert.deepEqual(plants, [{
    plantName: 'Bellis perennis', commonName: 'Daisy', dateTimeFound: '2026-01-01T12:00:00',
    image: 'data:image/jpeg;base64,abc'
  }]);
});

test('plants are ordered newest first, with undated records last', () => {
  const plants = [
    { plantId: 'undated', dateTimeFound: null },
    { plantId: 'old', dateTimeFound: '2025-12-31 23:59:59' },
    { plantId: 'new', dateTimeFound: 'Fri, 02 Jan 2026 09:00:00 GMT' },
    { plantId: 'middle', dateTimeFound: '2026-01-01T12:00:00' }
  ];
  assert.deepEqual(newestFirst(plants).map((plant) => plant.plantId), ['new', 'middle', 'old', 'undated']);
});

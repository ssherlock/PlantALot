import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newestFirst } from '../src/lib/plants.js';

test('plants are ordered newest first, with undated records last', () => {
  const plants = [
    { plantId: 'undated', dateTimeFound: null },
    { plantId: 'old', dateTimeFound: '2025-12-31 23:59:59' },
    { plantId: 'new', dateTimeFound: 'Fri, 02 Jan 2026 09:00:00 GMT' },
    { plantId: 'middle', dateTimeFound: '2026-01-01T12:00:00' }
  ];
  assert.deepEqual(newestFirst(plants).map((plant) => plant.plantId), ['new', 'middle', 'old', 'undated']);
});

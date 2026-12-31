import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import piexif from 'piexifjs';
import { addPhotoLocation, readPhotoLocation } from '../src/lib/photo-location.js';

const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';

test('GPS coordinates survive JPEG encoding in all hemispheres', async () => {
  for (const location of [
    { latitude: 51.507351, longitude: -0.127758 },
    { latitude: -33.86882, longitude: 151.209296 },
    { latitude: 0, longitude: 0 },
    { latitude: -90, longitude: 180 }
  ]) {
    const image = addPhotoLocation(jpeg, location);
    const extracted = await readPhotoLocation(Buffer.from(image.split(',')[1], 'base64'));
    assert.ok(Math.abs(extracted.latitude - location.latitude) < 0.000001);
    assert.ok(Math.abs(extracted.longitude - location.longitude) < 0.000001);
  }
});

test('photos without GPS return no location', async () => {
  const image = await readFile(new URL('../static/icon.png', import.meta.url));
  assert.equal(await readPhotoLocation(image), null);
});

test('blanked GPS values are treated as no location', async () => {
  const zero = [[0, 0], [0, 0], [0, 0]];
  const image = piexif.insert(piexif.dump({ GPS: { 1: 'N', 2: zero, 3: 'W', 4: zero } }), jpeg);
  assert.equal(await readPhotoLocation(Buffer.from(image.split(',')[1], 'base64')), null);
});

test('invalid coordinates are not written', () => {
  assert.throws(() => addPhotoLocation(jpeg, { latitude: 91, longitude: 0 }), /invalid GPS/);
  assert.throws(() => addPhotoLocation(jpeg, { latitude: 0, longitude: NaN }), /invalid GPS/);
});

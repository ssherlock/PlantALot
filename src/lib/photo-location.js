import exifr from 'exifr';
import piexif from 'piexifjs';

export function validLocation(location) {
  return Number.isFinite(location?.latitude) && Math.abs(location.latitude) <= 90 &&
    Number.isFinite(location?.longitude) && Math.abs(location.longitude) <= 180;
}

export async function readPhotoLocation(file) {
  // Missing, blanked or damaged GPS data must not stop the photo being used.
  try {
    const location = await exifr.gps(file);
    return validLocation(location) ? { latitude: location.latitude, longitude: location.longitude } : null;
  } catch {
    return null;
  }
}

function degreesMinutesSeconds(value) {
  const absolute = Math.abs(value);
  const degrees = Math.floor(absolute);
  const minutesValue = (absolute - degrees) * 60;
  const minutes = Math.floor(minutesValue);
  const seconds = Math.round((minutesValue - minutes) * 60 * 1000000);
  return [[degrees, 1], [minutes, 1], [seconds, 1000000]];
}

export function addPhotoLocation(image, location) {
  if (!validLocation(location)) throw new Error('Cannot add invalid GPS coordinates to the photo.');
  const gpsTags = {
    [piexif.GPSIFD.GPSVersionID]: [2, 3, 0, 0],
    [piexif.GPSIFD.GPSLatitudeRef]: location.latitude < 0 ? 'S' : 'N',
    [piexif.GPSIFD.GPSLatitude]: degreesMinutesSeconds(location.latitude),
    [piexif.GPSIFD.GPSLongitudeRef]: location.longitude < 0 ? 'W' : 'E',
    [piexif.GPSIFD.GPSLongitude]: degreesMinutesSeconds(location.longitude)
  };
  return piexif.insert(piexif.dump({ GPS: gpsTags }), image);
}

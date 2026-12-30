import { request } from './api.js';
import { getPlants, putPlants } from './storage.js';

// The API stores UTC; values without a timezone must not be read as local time.
function foundTime(plant) {
  let value = String(plant.dateTimeFound ?? '');
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(value)) value = `${value.replace(' ', 'T')}Z`;
  return Date.parse(value) || 0;
}

export const newestFirst = (plants) => [...plants].sort((a, b) => foundTime(b) - foundTime(a));

export function formatFound(plant) {
  const time = foundTime(plant);
  return time ? new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Unknown';
}

export async function loadPlants(session) {
  try {
    const data = await request('/get_user_plants', { token: session.token });
    if (!data || typeof data !== 'object') throw new Error('The API returned an invalid plant list.');
    const plants = Object.values(data);
    if (!plants.every((plant) => plant && plant.plantId != null && typeof plant.plantName === 'string')) {
      throw new Error('The API returned invalid plant records.');
    }
    const sorted = newestFirst(plants);
    await putPlants(session.userId, sorted);
    return { plants: sorted, offline: false };
  } catch (error) {
    if (error.status === 401 || error.status === 403) throw error;
    const cached = await getPlants(session.userId);
    if (!cached) throw error;
    return { plants: newestFirst(cached), offline: true, reason: error.message };
  }
}

export function safeUrl(url) {
  try {
    const parsed = new URL(url);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.href : null;
  } catch {
    return null;
  }
}

export function safePlantImage(plant) {
  if (typeof plant?.image === 'string' &&
      /^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/=\r\n]+$/.test(plant.image)) {
    return plant.image;
  }
  return safeUrl(plant?.imageUrl);
}

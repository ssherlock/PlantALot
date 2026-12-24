import { request } from './api.js';
import { getPlants, putPlants } from './storage.js';

export async function loadPlants(session) {
  try {
    const data = await request('/get_user_plants', { token: session.token });
    if (!data || typeof data !== 'object') throw new Error('The API returned an invalid plant list.');
    const plants = Object.values(data);
    if (!plants.every((plant) => plant && plant.plantId != null && typeof plant.plantName === 'string')) {
      throw new Error('The API returned invalid plant records.');
    }
    plants.reverse();
    await putPlants(session.userId, plants);
    return { plants, offline: false };
  } catch (error) {
    if (error.status === 401 || error.status === 403) throw error;
    const cached = await getPlants(session.userId);
    if (!cached) throw error;
    return { plants: cached, offline: true, reason: error.message };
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

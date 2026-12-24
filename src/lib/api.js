const base = import.meta.env?.VITE_API_BASE || '/api';

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export async function request(path, { token, headers = {}, ...options } = {}) {
  let response;
  try {
    response = await fetch(`${base}${path}`, {
      ...options,
      headers: { ...headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) }
    });
  } catch {
    throw new ApiError('Could not reach the API. Check your connection and server configuration.', 0);
  }
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new ApiError(`API returned an invalid response (HTTP ${response.status}).`, response.status);
  }
  if (!response.ok) {
    const message = token && (response.status === 401 || response.status === 403)
      ? 'Session expired or access denied. Please sign in again.'
      : data?.msg || data?.message || `API request failed (HTTP ${response.status}).`;
    throw new ApiError(message, response.status);
  }
  return data;
}

export function login(email, password) {
  return request('/login', { method: 'POST', headers: { 'Content-Type': 'application/json', emailAddress: email, password } });
}

export function register(name, email, password) {
  return request('/register', { method: 'POST', headers: { 'Content-Type': 'application/json', name, emailAddress: email, password } });
}

export function identify(token, item) {
  return request('/identify_plant', {
    method: 'POST',
    token,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: item.image, latitude: item.latitude, longitude: item.longitude })
  });
}

export function savePlant(token, payload) {
  return request('/add_plant', {
    method: 'POST', token, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  });
}

export function plantPayload(result, userId) {
  const suggestion = result?.suggestions?.[0];
  const plant = suggestion?.plant;
  if (result?.id == null || !plant?.name || !plant.url || !result.images?.[0]?.url ||
      typeof result.sent !== 'number' || typeof suggestion.probability !== 'number') {
    throw new Error('The identification service returned incomplete results.');
  }
  const date = new Date(result.sent * 1000);
  if (Number.isNaN(date.getTime())) throw new Error('The identification service returned an invalid date.');
  return {
    userId: String(userId), plantId: String(result.id), plantName: String(plant.name),
    imageUrl: String(result.images[0].url), latitude: result.latitude ?? null,
    longitude: result.longitude ?? null, plantInfoUrl: String(plant.url),
    dateTimeFound: date.toISOString().slice(0, 19).replace('T', ' '),
    commonName: String(plant.common_name ?? ''), probability: suggestion.probability
  };
}

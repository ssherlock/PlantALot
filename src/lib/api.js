const base = import.meta.env?.VITE_API_BASE || '/api';

export const plantOrgans = ['leaf', 'flower', 'fruit', 'bark'];

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

let unauthorizedHandler = () => {};
export function onUnauthorized(handler) {
  unauthorizedHandler = handler;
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
  if (token && response.status === 401) unauthorizedHandler(token);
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
  if (item.organ !== undefined && !plantOrgans.includes(item.organ)) {
    throw new Error('Choose a valid plant part: leaf, flower, fruit, or bark.');
  }
  const body = {
    image: item.image,
    ...(item.organ !== undefined ? { organ: item.organ } : {}),
    latitude: typeof item.latitude === 'number' && Number.isFinite(item.latitude) ? item.latitude : null,
    longitude: typeof item.longitude === 'number' && Number.isFinite(item.longitude) ? item.longitude : null
  };
  return request('/identify_plant', {
    method: 'POST',
    token,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

export function savePlant(token, payload) {
  return request('/add_plant', {
    method: 'POST', token, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  });
}

export function deletePlant(token, plantId) {
  if (typeof plantId !== 'string' || !plantId.trim()) {
    throw new Error('A valid plant ID is required.');
  }
  return request('/delete_plant', {
    method: 'DELETE',
    token,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ plantId })
  });
}

const safeImageUrl = (url) => {
  try {
    const parsed = new URL(url);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.href : null;
  } catch {
    return null;
  }
};

const isMatch = (match) => typeof match?.plantName === 'string' && !!match.plantName &&
  typeof match.probability === 'number' && Array.isArray(match.commonNames);

export function identificationImages(match) {
  if (!Array.isArray(match?.images)) return [];
  return match.images
    .map((image) => {
      const url = safeImageUrl(image?.url);
      if (!url) return null;
      return {
        url,
        author: typeof image.author === 'string' ? image.author : null,
        license: typeof image.license === 'string' ? image.license : null,
        citation: typeof image.citation === 'string' ? image.citation : null
      };
    })
    .filter(Boolean);
}

export function identificationMatches(result) {
  const matches = (Array.isArray(result?.results) ? result.results : []).filter(isMatch);
  if (!matches.length) throw new Error('The identification service returned incomplete results.');
  return matches
    .map((match) => ({ ...match, images: identificationImages(match) }))
    .sort((a, b) => b.probability - a.probability);
}

export function plantPayload(result, userId, item) {
  const match = result?.results?.[0];
  if (!isMatch(match)) {
    throw new Error('The identification service returned incomplete results.');
  }
  if (!item?.id || typeof item.image !== 'string' || !item.image) {
    throw new Error('The identification queue item is missing the image or a stable plant identifier.');
  }

  // Saving happens after review, so use the time the photo was queued.
  const now = new Date(item.createdAt ?? Date.now());
  const dateTimeFound =
    `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')} ` +
    `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}:${String(now.getUTCSeconds()).padStart(2, '0')}`;
  const image = item.image.startsWith('data:image/')
    ? item.image
    : `data:image/jpeg;base64,${item.image}`;

  return {
    userId: String(userId),
    plantId: String(item.id),
    image,
    latitude: typeof item.latitude === 'number' && Number.isFinite(item.latitude) ? item.latitude : null,
    longitude: typeof item.longitude === 'number' && Number.isFinite(item.longitude) ? item.longitude : null,
    dateTimeFound,
    probability: match.probability,
    plantName: String(match.plantName),
    plantInfoUrl: null,
    commonName: String(match.commonNames.find((name) => typeof name === 'string' && name) ?? '')
  };
}

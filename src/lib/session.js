import { writable, get } from 'svelte/store';
import { request, login as apiLogin, onUnauthorized } from './api.js';

const key = 'plantalot-session';
export const session = writable(null);
export const sessionNotice = writable('');
const expired = 'Your session expired. Please sign in again.';

onUnauthorized((token) => {
  if (get(session)?.token !== token) return;
  signOut();
  sessionNotice.set(expired);
});

export async function restoreSession() {
  const stored = localStorage.getItem(key);
  if (!stored) return;
  let previous;
  try {
    previous = JSON.parse(stored);
    if (!previous?.token || previous.userId == null) throw new Error('Invalid saved session');
  } catch {
    localStorage.removeItem(key);
    sessionNotice.set('The saved session was invalid. Please sign in again.');
    return;
  }
  try {
    const user = await request('/get_user_details', { token: previous.token });
    if (user?.userId == null || !user.name) throw new Error('The API returned invalid user details.');
    const current = { token: previous.token, userId: user.userId, name: user.name };
    localStorage.setItem(key, JSON.stringify(current));
    session.set(current);
  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      localStorage.removeItem(key);
      sessionNotice.set(expired);
      return;
    }
    if (error.status === 0) {
      session.set({ ...previous, offline: true });
      return;
    }
    throw error;
  }
}

export async function signIn(email, password) {
  const result = await apiLogin(email, password);
  if (typeof result?.accessToken !== 'string' || !result.accessToken) throw new Error('The API did not return an access token.');
  const user = await request('/get_user_details', { token: result.accessToken });
  if (user?.userId == null || !user.name) throw new Error('The API returned invalid user details.');
  const current = { token: result.accessToken, userId: user.userId, name: user.name };
  localStorage.setItem(key, JSON.stringify(current));
  sessionNotice.set('');
  session.set(current);
}

export function signOut() {
  localStorage.removeItem(key);
  session.set(null);
}

export function currentSession() {
  return get(session);
}

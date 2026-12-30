import { identificationMatches, identify, plantPayload, savePlant } from './api.js';
import { allQueue, claimPending, getQueueItem, putQueue } from './storage.js';
import { currentSession } from './session.js';

let running = null;
let resyncRequested = false;
export const queueChanged = () => window.dispatchEvent(new Event('plantalot-queue'));

// Callers that arrive during a sync share its promise, which also covers their new items.
export function syncQueue() {
  resyncRequested = true;
  running ??= (async () => {
    try {
      while (resyncRequested) {
        resyncRequested = false;
        await identifyPending();
      }
    } finally {
      running = null;
    }
  })();
  return running;
}

// Identification only: nothing is saved until the user confirms a match.
async function identifyPending() {
  const session = currentSession();
  if (!session) return;
  while (currentSession()?.token === session.token && navigator.onLine) {
    const candidate = (await allQueue(session.userId)).find((item) => item.status === 'pending');
    if (!candidate) break;
    const item = await claimPending(candidate.id, session.userId);
    if (!item) continue;
    queueChanged();
    try {
      const results = identificationMatches(await identify(session.token, item));
      await putQueue({ ...item, status: 'identified', results });
      queueChanged();
    } catch (error) {
      const unauthorized = error.status === 401 || error.status === 403;
      await putQueue({ ...item, status: error.status === 0 ? 'pending' : unauthorized ? 'auth-required' : 'failed', error: error.message });
      queueChanged();
      if (error.status === 0 || unauthorized) break;
    }
  }
}

function sessionFor(item) {
  const session = currentSession();
  if (!session || String(session.userId) !== item?.userId) throw new Error('Sign in as the original account to continue.');
  return session;
}

async function send(item, token) {
  // Persist the uncertain state before sending: a lost response must not look unsaved.
  const saving = { ...item, status: 'saving', error: 'Save may have been interrupted. Check your plants before retrying.' };
  await putQueue(saving);
  queueChanged();
  try {
    await savePlant(token, saving.payload);
  } catch (error) {
    // 409 means this plantId is already saved.
    if (error.status !== 409) {
      const rejected = error.status >= 400 && error.status < 500;
      await putQueue({
        ...saving,
        status: rejected ? 'identified' : 'uncertain',
        error: rejected ? error.message : `${error.message} Check your plants before retrying; the save may have succeeded.`
      });
      queueChanged();
      throw error;
    }
  }
  await putQueue({ ...saving, status: 'completed', image: null, error: '' });
  queueChanged();
}

export async function saveMatch(id, match) {
  const item = await getQueueItem(id);
  const session = sessionFor(item);
  if (item.status !== 'identified') throw new Error('This photo is no longer waiting for confirmation.');
  await send({ ...item, payload: plantPayload({ results: [match] }, session.userId, item) }, session.token);
}

export async function retryItem(item) {
  if (item.status === 'uncertain' || item.status === 'saving') {
    await send(item, sessionFor(item).token);
  } else {
    await putQueue({ ...item, status: 'pending', error: '' });
    queueChanged();
    await syncQueue();
  }
}

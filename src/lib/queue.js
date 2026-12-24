import { identify, plantPayload, savePlant } from './api.js';
import { allQueue, claimPending, putQueue } from './storage.js';
import { currentSession } from './session.js';

let syncing = false;
let resyncRequested = false;
export const queueChanged = () => window.dispatchEvent(new Event('plantalot-queue'));

export async function syncQueue() {
  const session = currentSession();
  if (syncing) {
    resyncRequested = true;
    return;
  }
  if (!session || !navigator.onLine) return;
  syncing = true;
  try {
    while (true) {
      if (currentSession()?.token !== session.token || !navigator.onLine) break;
      const candidate = (await allQueue(session.userId)).find((item) => item.status === 'pending');
      if (!candidate) break;
      let item = await claimPending(candidate.id, session.userId);
      if (!item) continue;
      queueChanged();
      try {
        const result = await identify(session.token, item);
        const payload = plantPayload(result, session.userId);
        item = { ...item, status: 'identified', payload };
        await putQueue(item);
      } catch (error) {
        item = { ...item, status: error.status === 0 ? 'pending' : error.status === 401 || error.status === 403 ? 'auth-required' : 'failed', error: error.message };
        await putQueue(item);
        queueChanged();
        if (error.status === 0 || error.status === 401 || error.status === 403) break;
        continue;
      }
      if (currentSession()?.token !== session.token) break;
      // Persist the uncertain state before sending: a lost response must not trigger an automatic duplicate.
      item = { ...item, status: 'saving', error: 'Save may have been interrupted. Check your plants before retrying.' };
      await putQueue(item);
      queueChanged();
      try {
        await savePlant(session.token, item.payload);
        item = { ...item, status: 'completed', image: null, error: '' };
      } catch (error) {
        item = { ...item, status: 'uncertain', error: `${error.message} Check your plants before retrying; the save may have succeeded.` };
      }
      await putQueue(item);
      queueChanged();
    }
  } finally {
    syncing = false;
    if (resyncRequested) {
      resyncRequested = false;
      await syncQueue();
    }
  }
}

export async function retryItem(item) {
  if (item.status === 'uncertain' || item.status === 'identified' || item.status === 'saving') {
    const session = currentSession();
    if (!session || String(session.userId) !== item.userId) throw new Error('Sign in as the original account to retry.');
    const saving = { ...item, status: 'saving', error: 'Save may have been interrupted. Check your plants before retrying.' };
    await putQueue(saving);
    queueChanged();
    try {
      await savePlant(session.token, item.payload);
      await putQueue({ ...saving, status: 'completed', image: null, error: '' });
    } catch (error) {
      await putQueue({ ...saving, status: 'uncertain', error: `${error.message} Check your plants before retrying; the save may have succeeded.` });
      throw error;
    } finally {
      queueChanged();
    }
  } else {
    await putQueue({ ...item, status: 'pending', error: '' });
    queueChanged();
    await syncQueue();
  }
}

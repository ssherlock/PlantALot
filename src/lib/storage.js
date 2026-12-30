const dbName = 'plantalot';
const maxQueue = 20;

function open() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('plants');
      request.result.createObjectStore('queue', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Local storage is blocked by another tab.'));
  });
}

async function transaction(store, mode, action) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const request = action(tx.objectStore(store));
    tx.oncomplete = () => { db.close(); resolve(request?.result); };
    tx.onerror = () => { db.close(); reject(tx.error); };
    tx.onabort = () => { db.close(); reject(tx.error || new Error('Local storage transaction aborted.')); };
  });
}

export const getPlants = (userId) => transaction('plants', 'readonly', (store) => store.get(String(userId)));
export const putPlants = (userId, plants) => transaction('plants', 'readwrite', (store) => store.put(plants, String(userId)));
export const allQueue = async (userId) => (await transaction('queue', 'readonly', (store) => store.getAll())).filter((item) => item.userId === String(userId));
export const getQueueItem = (id) => transaction('queue', 'readonly', (store) => store.get(id));
export const putQueue = (item) => transaction('queue', 'readwrite', (store) => store.put(item));
export const deleteQueue = (id) => transaction('queue', 'readwrite', (store) => store.delete(id));

export async function unblockAuth(userId) {
  const items = await allQueue(userId);
  for (const item of items) {
    if (item.status === 'auth-required') await putQueue({ ...item, status: 'pending', error: '' });
  }
}

export async function enqueue(item) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('queue', 'readwrite');
    const store = tx.objectStore('queue');
    const count = store.count();
    let full = false;
    count.onsuccess = () => {
      if (count.result >= maxQueue) { full = true; tx.abort(); }
      else store.add(item);
    };
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
    tx.onabort = () => { db.close(); reject(full ? new Error(`The photo queue is full (${maxQueue} items). Delete an item first.`) : tx.error); };
  });
}

export async function claimPending(id, userId) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('queue', 'readwrite');
    const store = tx.objectStore('queue');
    const request = store.get(id);
    let claimed = null;
    request.onsuccess = () => {
      const item = request.result;
      if (item?.status === 'pending' && item.userId === String(userId)) {
        claimed = { ...item, status: 'identifying', error: '' };
        store.put(claimed);
      }
    };
    tx.oncomplete = () => { db.close(); resolve(claimed); };
    tx.onerror = () => { db.close(); reject(tx.error); };
    tx.onabort = () => { db.close(); reject(tx.error); };
  });
}

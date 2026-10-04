let database;
export const locked = (task) => {
  if (!navigator.locks)
    throw new Error('This browser cannot safely save offline changes. Update your browser.');
  return navigator.locks.request('negosyo-offline-workspace', task);
};
async function open() {
  if (!database)
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open('negosyo-offline', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('workspaces');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(new Error('Device storage is unavailable. Enable browser storage before saving.'));
    });
  return database;
}
export async function read(key) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('workspaces', 'readonly');
    const request = tx.objectStore('workspaces').get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function write(key, value) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('workspaces', 'readwrite');
    tx.objectStore('workspaces').put(value, key);
    tx.oncomplete = resolve;
    tx.onabort = tx.onerror = () =>
      reject(
        new Error(
          'Unable to save on this device. Storage may be full. Your changes have not been saved.',
        ),
      );
  });
}
export async function remove(key) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('workspaces', 'readwrite');
    tx.objectStore('workspaces').delete(key);
    tx.oncomplete = resolve;
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}

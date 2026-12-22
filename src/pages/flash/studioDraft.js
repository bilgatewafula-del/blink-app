// One unfinished video per account, kept on this device (IndexedDB can hold the file itself).
const open = () => new Promise((res, rej) => {
  const r = indexedDB.open('blink-studio', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('drafts');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
const run = async (mode, fn) => {
  try {
    const db = await open();
    return await new Promise((res, rej) => {
      const tx = db.transaction('drafts', mode);
      const req = fn(tx.objectStore('drafts'));
      tx.oncomplete = () => { db.close(); res(req.result); };
      tx.onerror = tx.onabort = () => { db.close(); rej(tx.error); };
    });
  } catch { return null; }
};
export const saveDraft = (uid, draft) => run('readwrite', (s) => s.put(draft, uid));
export const loadDraft = (uid) => run('readonly', (s) => s.get(uid));
export const clearDraft = (uid) => run('readwrite', (s) => s.delete(uid));

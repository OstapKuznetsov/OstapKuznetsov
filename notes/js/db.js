// On-device storage (IndexedDB). Nothing is sent to the internet.
const DB = (() => {
  let db = null;
  const open = () => new Promise((res, rej) => {
    const r = indexedDB.open('zeszyt', 2);
    r.onupgradeneeded = () => {
      const d = r.result;
      // version 1: notebooks, pages, folders, settings; version 2: own stickers
      ['notebooks', 'pages', 'folders', 'stickers'].forEach((n) => { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, { keyPath: 'id' }); });
      if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta', { keyPath: 'k' });
    };
    r.onsuccess = () => { db = r.result; res(db); };
    r.onerror = () => rej(r.error);
  });
  const run = (store, mode, fn) => new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => res(req && 'result' in req ? req.result : undefined);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });
  return {
    open,
    all: (s) => run(s, 'readonly', (st) => st.getAll()),
    get: (s, k) => run(s, 'readonly', (st) => st.get(k)),
    put: (s, v) => run(s, 'readwrite', (st) => st.put(v)),
    del: (s, k) => run(s, 'readwrite', (st) => st.delete(k)),
    putMany: (s, list) => run(s, 'readwrite', (st) => { list.forEach((v) => st.put(v)); }),
    delMany: (s, keys) => run(s, 'readwrite', (st) => { keys.forEach((k) => st.delete(k)); }),
    getMany: async (s, keys) => {
      const out = await Promise.all(keys.map((k) => run(s, 'readonly', (st) => st.get(k))));
      return out;
    },
  };
})();
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

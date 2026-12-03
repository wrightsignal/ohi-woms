/** Tiny IndexedDB key-value store for the upload queue (no library needed). */

const DB_NAME = "ohi-uploads";
const STORE = "queue";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const idbAll = <T>() => run<T[]>("readonly", (s) => s.getAll() as IDBRequest<T[]>);
export const idbPut = <T>(item: T) => run("readwrite", (s) => s.put(item)).then(() => undefined);
export const idbDelete = (id: string) => run("readwrite", (s) => s.delete(id)).then(() => undefined);

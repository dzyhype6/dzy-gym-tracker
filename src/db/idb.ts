/**
 * Minimal promise wrapper over IndexedDB.
 *
 * Deliberately hand-rolled rather than pulling in a library: the app only needs
 * key-value object stores with a couple of indexes, and this keeps the offline
 * bundle small.
 */

export const DB_NAME = 'dzy-gym-tracker';
export const DB_VERSION = 1;

export const STORES = {
  exercises: 'exercises',
  workouts: 'workouts',
  routines: 'routines',
  metrics: 'metrics',
  settings: 'settings',
} as const;

export type StoreName = (typeof STORES)[keyof typeof STORES];

let dbPromise: Promise<IDBDatabase> | null = null;

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function upgrade(db: IDBDatabase): void {
  if (!db.objectStoreNames.contains(STORES.exercises)) {
    const store = db.createObjectStore(STORES.exercises, { keyPath: 'id' });
    store.createIndex('by-muscleGroup', 'muscleGroup');
    store.createIndex('by-name', 'name');
  }
  if (!db.objectStoreNames.contains(STORES.workouts)) {
    const store = db.createObjectStore(STORES.workouts, { keyPath: 'id' });
    store.createIndex('by-startedAt', 'startedAt');
  }
  if (!db.objectStoreNames.contains(STORES.routines)) {
    db.createObjectStore(STORES.routines, { keyPath: 'id' });
  }
  if (!db.objectStoreNames.contains(STORES.metrics)) {
    const store = db.createObjectStore(STORES.metrics, { keyPath: 'id' });
    store.createIndex('by-date', 'date');
  }
  if (!db.objectStoreNames.contains(STORES.settings)) {
    // Single-row store keyed manually; see repo.getSettings.
    db.createObjectStore(STORES.settings);
  }
}

export function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => upgrade(req.result);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () =>
        reject(new Error('Database upgrade blocked — close other tabs of this app.'));
    });
  }
  return dbPromise;
}

/** Test hook: forces the next openDb() to reopen the connection. */
export function resetDbConnection(): void {
  dbPromise = null;
}

async function tx<T>(
  store: StoreName,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => Promise<T> | T,
): Promise<T> {
  const db = await openDb();
  const transaction = db.transaction(store, mode);
  const result = await fn(transaction.objectStore(store));
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
  return result;
}

export function getAll<T>(store: StoreName): Promise<T[]> {
  return tx(store, 'readonly', (s) => request<T[]>(s.getAll()));
}

export function get<T>(store: StoreName, key: IDBValidKey): Promise<T | undefined> {
  return tx(store, 'readonly', (s) => request<T | undefined>(s.get(key)));
}

export function put<T>(store: StoreName, value: T, key?: IDBValidKey): Promise<void> {
  return tx(store, 'readwrite', async (s) => {
    await request(key === undefined ? s.put(value) : s.put(value, key));
  });
}

export function putMany<T>(store: StoreName, values: T[]): Promise<void> {
  return tx(store, 'readwrite', async (s) => {
    for (const value of values) await request(s.put(value));
  });
}

export function remove(store: StoreName, key: IDBValidKey): Promise<void> {
  return tx(store, 'readwrite', async (s) => {
    await request(s.delete(key));
  });
}

export function clear(store: StoreName): Promise<void> {
  return tx(store, 'readwrite', async (s) => {
    await request(s.clear());
  });
}

export function count(store: StoreName): Promise<number> {
  return tx(store, 'readonly', (s) => request<number>(s.count()));
}

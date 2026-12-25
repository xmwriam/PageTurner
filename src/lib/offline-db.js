/**
 * Local IndexedDB cache for offline reading and queued progress sync.
 * Falls back cleanly to an in-memory store when IndexedDB is unavailable (private mode, tests).
 */

const DB_NAME = "pageturner-offline";
const DB_VERSION = 1;
const STORES = Object.freeze({
  SHELVES: "shelves",
  BOOKS: "bookContent",
  PROGRESS_QUEUE: "progressQueue",
});

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

/** In-memory implementation with the exact same async API; used for tests and fallback. */
export function createMemoryOfflineStore() {
  const shelves = new Map();
  const books = new Map();
  const queue = new Map();

  return {
    async cacheShelf(userId, { books: bookRows, progress }) {
      if (!userId) return;
      shelves.set(userId, { userId, books: structuredClone(bookRows), progress: structuredClone(progress), updatedAt: new Date().toISOString() });
    },
    async getCachedShelf(userId) {
      return userId ? structuredClone(shelves.get(userId) ?? null) : null;
    },
    async cacheBookContent(bookId, userId, book) {
      if (!bookId || !book) return;
      books.set(bookId, { id: bookId, userId: userId ?? null, book: structuredClone(book), cachedAt: new Date().toISOString() });
    },
    async getCachedBookContent(bookId) {
      return bookId ? structuredClone(books.get(bookId) ?? null) : null;
    },
    async deleteCachedBook(bookId) {
      if (!bookId) return;
      books.delete(bookId);
      queue.delete(bookId);
    },
    async listCachedBookIds(userId = null) {
      const ids = new Set();
      for (const entry of books.values()) {
        if (!userId || entry.userId === userId) ids.add(entry.id);
      }
      return ids;
    },
    async enqueueProgress({ bookId, userId, chapter, anchor, updatedAt = new Date().toISOString() }) {
      if (!bookId) return null;
      const entry = { bookId, userId: userId ?? null, chapter, anchor, updatedAt };
      queue.set(bookId, entry);
      return entry;
    },
    async getPendingProgress(bookId) {
      return bookId ? structuredClone(queue.get(bookId) ?? null) : null;
    },
    async listPendingProgress(userId = null) {
      return [...queue.values()].filter((item) => !userId || item.userId === userId).map((item) => structuredClone(item));
    },
    async removePendingProgress(bookId, expectedUpdatedAt = null) {
      const current = queue.get(bookId);
      if (!current) return;
      if (expectedUpdatedAt && current.updatedAt !== expectedUpdatedAt) return;
      queue.delete(bookId);
    },
    async clearAll() {
      shelves.clear();
      books.clear();
      queue.clear();
    },
  };
}

/** IndexedDB-backed offline store. Gracefully falls back to memory if opening IndexedDB fails. */
export function createOfflineStore(idb = globalThis.indexedDB) {
  const fallback = createMemoryOfflineStore();
  if (!idb) return fallback;

  let dbPromise = null;
  let useFallback = false;

  function openDb() {
    if (useFallback) return Promise.resolve(null);
    dbPromise ??= new Promise((resolve) => {
      try {
        const request = idb.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORES.SHELVES)) db.createObjectStore(STORES.SHELVES, { keyPath: "userId" });
          if (!db.objectStoreNames.contains(STORES.BOOKS)) db.createObjectStore(STORES.BOOKS, { keyPath: "id" });
          if (!db.objectStoreNames.contains(STORES.PROGRESS_QUEUE)) {
            db.createObjectStore(STORES.PROGRESS_QUEUE, { keyPath: "bookId" });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => {
          useFallback = true;
          resolve(null);
        };
      } catch {
        useFallback = true;
        resolve(null);
      }
    });
    return dbPromise;
  }

  async function withStore(storeName, mode, run, fallbackFn) {
    const db = await openDb();
    if (!db) return fallbackFn();
    try {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const result = await run(store);
      await txDone(tx);
      return result;
    } catch (error) {
      console.warn("IndexedDB operation failed, using fallback:", error?.message ?? error);
      return fallbackFn();
    }
  }

  return {
    cacheShelf(userId, { books, progress }) {
      if (!userId) return Promise.resolve();
      const record = { userId, books, progress, updatedAt: new Date().toISOString() };
      return withStore(
        STORES.SHELVES,
        "readwrite",
        (store) => requestToPromise(store.put(record)),
        () => fallback.cacheShelf(userId, { books, progress }),
      );
    },
    getCachedShelf(userId) {
      if (!userId) return Promise.resolve(null);
      return withStore(
        STORES.SHELVES,
        "readonly",
        async (store) => (await requestToPromise(store.get(userId))) ?? null,
        () => fallback.getCachedShelf(userId),
      );
    },
    cacheBookContent(bookId, userId, book) {
      if (!bookId || !book) return Promise.resolve();
      const record = { id: bookId, userId: userId ?? null, book, cachedAt: new Date().toISOString() };
      return withStore(
        STORES.BOOKS,
        "readwrite",
        (store) => requestToPromise(store.put(record)),
        () => fallback.cacheBookContent(bookId, userId, book),
      );
    },
    getCachedBookContent(bookId) {
      if (!bookId) return Promise.resolve(null);
      return withStore(
        STORES.BOOKS,
        "readonly",
        async (store) => (await requestToPromise(store.get(bookId))) ?? null,
        () => fallback.getCachedBookContent(bookId),
      );
    },
    async deleteCachedBook(bookId) {
      if (!bookId) return;
      const db = await openDb();
      if (!db) return fallback.deleteCachedBook(bookId);
      try {
        const tx = db.transaction([STORES.BOOKS, STORES.PROGRESS_QUEUE], "readwrite");
        tx.objectStore(STORES.BOOKS).delete(bookId);
        tx.objectStore(STORES.PROGRESS_QUEUE).delete(bookId);
        await txDone(tx);
      } catch {
        await fallback.deleteCachedBook(bookId);
      }
    },
    listCachedBookIds(userId = null) {
      return withStore(
        STORES.BOOKS,
        "readonly",
        async (store) => {
          const all = await requestToPromise(store.getAll());
          return new Set(all.filter((entry) => !userId || entry.userId === userId).map((entry) => entry.id));
        },
        () => fallback.listCachedBookIds(userId),
      );
    },
    enqueueProgress({ bookId, userId, chapter, anchor, updatedAt = new Date().toISOString() }) {
      if (!bookId) return Promise.resolve(null);
      const record = { bookId, userId: userId ?? null, chapter, anchor, updatedAt };
      return withStore(
        STORES.PROGRESS_QUEUE,
        "readwrite",
        async (store) => {
          await requestToPromise(store.put(record));
          return record;
        },
        () => fallback.enqueueProgress(record),
      );
    },
    getPendingProgress(bookId) {
      if (!bookId) return Promise.resolve(null);
      return withStore(
        STORES.PROGRESS_QUEUE,
        "readonly",
        async (store) => (await requestToPromise(store.get(bookId))) ?? null,
        () => fallback.getPendingProgress(bookId),
      );
    },
    listPendingProgress(userId = null) {
      return withStore(
        STORES.PROGRESS_QUEUE,
        "readonly",
        async (store) => {
          const all = await requestToPromise(store.getAll());
          return all.filter((item) => !userId || item.userId === userId);
        },
        () => fallback.listPendingProgress(userId),
      );
    },
    removePendingProgress(bookId, expectedUpdatedAt = null) {
      if (!bookId) return Promise.resolve();
      return withStore(
        STORES.PROGRESS_QUEUE,
        "readwrite",
        async (store) => {
          const current = await requestToPromise(store.get(bookId));
          if (!current) return;
          if (expectedUpdatedAt && current.updatedAt !== expectedUpdatedAt) return;
          await requestToPromise(store.delete(bookId));
        },
        () => fallback.removePendingProgress(bookId, expectedUpdatedAt),
      );
    },
    async clearAll() {
      const db = await openDb();
      if (!db) return fallback.clearAll();
      try {
        const tx = db.transaction([STORES.SHELVES, STORES.BOOKS, STORES.PROGRESS_QUEUE], "readwrite");
        tx.objectStore(STORES.SHELVES).clear();
        tx.objectStore(STORES.BOOKS).clear();
        tx.objectStore(STORES.PROGRESS_QUEUE).clear();
        await txDone(tx);
      } catch {
        await fallback.clearAll();
      }
    },
  };
}

export const offlineStore = createOfflineStore();

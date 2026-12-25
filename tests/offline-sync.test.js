import { describe, it, expect, vi } from "vitest";
import { createMemoryOfflineStore } from "../src/lib/offline-db.js";
import { resolveProgressConflict, mergeProgressWithPending, flushProgressQueue } from "../src/lib/sync-queue.js";
import { loadLibraryBook } from "../src/reader/book-loader.js";

const sampleBook = {
  title: "Offline Novel",
  author: "Author",
  format: "epub",
  chapters: [{ title: "Ch 1", paragraphs: ["First paragraph.", "Second paragraph."] }],
};

describe("offline store & conflict resolution", () => {
  it("resolves progress conflicts by newest timestamp, then reading position", () => {
    const older = { chapter: 1, anchor: 4, updated_at: "2026-01-01T10:00:00Z" };
    const newer = { chapter: 2, anchor: 0, updated_at: "2026-01-01T11:00:00Z" };

    expect(resolveProgressConflict(newer, older).winner).toBe("local");
    expect(resolveProgressConflict(older, newer).winner).toBe("remote");

    // Equal timestamps: further along in the book wins
    const sameTsBehind = { chapter: 2, anchor: 3, updated_at: "2026-01-01T11:00:00Z" };
    const sameTsAhead = { chapter: 2, anchor: 9, updated_at: "2026-01-01T11:00:00Z" };
    expect(resolveProgressConflict(sameTsAhead, sameTsBehind).winner).toBe("local");
    expect(resolveProgressConflict(sameTsBehind, sameTsAhead).winner).toBe("remote");
  });

  it("merges pending offline progress into shelf progress map without clobbering newer remote entries", () => {
    const remote = {
      b1: { book_id: "b1", chapter: 1, anchor: 0, updated_at: "2026-01-01T10:00:00Z" },
      b2: { book_id: "b2", chapter: 5, anchor: 0, updated_at: "2026-01-02T10:00:00Z" },
    };
    const pending = [
      { bookId: "b1", userId: "u1", chapter: 3, anchor: 2, updatedAt: "2026-01-01T12:00:00Z" },
      { bookId: "b2", userId: "u1", chapter: 2, anchor: 0, updatedAt: "2026-01-01T12:00:00Z" },
    ];

    const merged = mergeProgressWithPending(remote, pending);
    expect(merged.b1.chapter).toBe(3);
    expect(merged.b2.chapter).toBe(5);
  });

  it("flushes newer pending progress, discards stale entries, and retains failed items", async () => {
    const store = createMemoryOfflineStore();
    await store.enqueueProgress({ bookId: "b1", userId: "u1", chapter: 4, anchor: 1, updatedAt: "2026-01-02T10:00:00Z" });
    await store.enqueueProgress({ bookId: "b2", userId: "u1", chapter: 1, anchor: 0, updatedAt: "2026-01-01T08:00:00Z" });
    await store.enqueueProgress({ bookId: "b3", userId: "u1", chapter: 2, anchor: 0, updatedAt: "2026-01-02T10:00:00Z" });

    const savedCalls = [];
    const result = await flushProgressQueue({
      supabase: {},
      store,
      userId: "u1",
      fetchRemoteProgress: async (_s, bookId) => {
        if (bookId === "b1") return { chapter: 2, anchor: 0, updated_at: "2026-01-01T10:00:00Z" };
        if (bookId === "b2") return { chapter: 5, anchor: 0, updated_at: "2026-01-02T10:00:00Z" };
        throw new Error("network down");
      },
      saveRemoteProgress: async (_s, payload) => savedCalls.push(payload),
    });

    expect(result).toEqual({ synced: 1, discarded: 1, failed: 1 });
    expect(savedCalls).toHaveLength(1);
    expect(savedCalls[0].bookId).toBe("b1");

    const remaining = await store.listPendingProgress("u1");
    expect(remaining.map((r) => r.bookId)).toEqual(["b3"]);
  });

  it("protects newer queued progress when an older in-flight save finishes", async () => {
    const store = createMemoryOfflineStore();
    await store.enqueueProgress({ bookId: "b1", userId: "u1", chapter: 2, anchor: 5, updatedAt: "2026-01-01T10:05:00Z" });
    await store.removePendingProgress("b1", "2026-01-01T10:00:00Z"); // stale timestamp
    expect((await store.getPendingProgress("b1"))?.chapter).toBe(2);

    await store.removePendingProgress("b1", "2026-01-01T10:05:00Z"); // matching timestamp
    expect(await store.getPendingProgress("b1")).toBeNull();
  });

  it("opens cached books offline and fails clearly when uncached", async () => {
    const store = createMemoryOfflineStore();
    await store.cacheBookContent("b1", "u1", sampleBook);
    await store.enqueueProgress({ bookId: "b1", userId: "u1", chapter: 0, anchor: 1, updatedAt: "2026-01-01T12:00:00Z" });

    const loaded = await loadLibraryBook(null, "b1", { offline: store, online: false });
    expect(loaded.fromCache).toBe(true);
    expect(loaded.book.title).toBe("Offline Novel");
    expect(loaded.saved).toEqual({ chapter: 0, anchor: 1, updated_at: "2026-01-01T12:00:00Z" });

    await expect(loadLibraryBook(null, "missing", { offline: store, online: false })).rejects.toThrow(/offline/i);
  });
});

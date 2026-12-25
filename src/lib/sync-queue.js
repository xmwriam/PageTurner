/**
 * Offline progress sync queue with timestamp-based conflict resolution.
 *
 * When a reader turns pages offline (or a save fails due to flaky connectivity), the position
 * stays queued in IndexedDB with its client timestamp. Once back online, each queued item is
 * compared against Supabase's stored `updated_at` so a stale offline device never overwrites
 * a newer reading session from another device.
 */
import { fetchProgress, saveProgress } from "./books-api.js";

function normalizeProgress(entry) {
  if (!entry || typeof entry.chapter !== "number") return null;
  const updatedAt = entry.updated_at ?? entry.updatedAt ?? null;
  return {
    chapter: entry.chapter,
    anchor: entry.anchor ?? 0,
    updated_at: updatedAt,
  };
}

function timestampMs(iso) {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Picks the winning reading position between a local record and a remote record.
 * Newer `updated_at` wins; if timestamps tie or are missing, the further-along position wins.
 *
 * @param {{ chapter: number, anchor?: number, updated_at?: string, updatedAt?: string } | null} localRaw
 * @param {{ chapter: number, anchor?: number, updated_at?: string, updatedAt?: string } | null} remoteRaw
 * @returns {{ winner: "local" | "remote" | null, progress: { chapter: number, anchor: number, updated_at: string | null } | null }}
 */
export function resolveProgressConflict(localRaw, remoteRaw) {
  const local = normalizeProgress(localRaw);
  const remote = normalizeProgress(remoteRaw);

  if (!local && !remote) return { winner: null, progress: null };
  if (local && !remote) return { winner: "local", progress: local };
  if (!local && remote) return { winner: "remote", progress: remote };

  const localTs = timestampMs(local.updated_at);
  const remoteTs = timestampMs(remote.updated_at);

  if (localTs !== remoteTs) {
    return localTs > remoteTs ? { winner: "local", progress: local } : { winner: "remote", progress: remote };
  }

  // Equal or missing timestamps: prefer whichever has progressed further in the book.
  if (local.chapter !== remote.chapter) {
    return local.chapter > remote.chapter ? { winner: "local", progress: local } : { winner: "remote", progress: remote };
  }
  if (local.anchor > remote.anchor) return { winner: "local", progress: local };
  return { winner: "remote", progress: remote };
}

/**
 * Overlays queued offline progress onto a bookId -> progress map so the library UI reflects
 * local offline reading immediately without waiting for network sync.
 */
export function mergeProgressWithPending(remoteByBook, pendingItems) {
  const merged = { ...remoteByBook };
  for (const item of pendingItems) {
    const resolved = resolveProgressConflict(item, merged[item.bookId] ?? null);
    if (resolved.winner === "local" && resolved.progress) {
      merged[item.bookId] = {
        book_id: item.bookId,
        chapter: resolved.progress.chapter,
        anchor: resolved.progress.anchor,
        updated_at: resolved.progress.updated_at,
      };
    }
  }
  return merged;
}

/**
 * Pushes all queued progress entries that are newer than Supabase, and drops entries superseded
 * by a newer session on another device. Failed entries stay queued for the next retry.
 *
 * @param {{
 *   supabase: object,
 *   store: ReturnType<import("./offline-db.js").createMemoryOfflineStore>,
 *   userId?: string | null,
 *   fetchRemoteProgress?: typeof fetchProgress,
 *   saveRemoteProgress?: typeof saveProgress
 * }} options
 * @returns {Promise<{ synced: number, discarded: number, failed: number }>}
 */
export async function flushProgressQueue({
  supabase,
  store,
  userId = null,
  fetchRemoteProgress = fetchProgress,
  saveRemoteProgress = saveProgress,
}) {
  const pending = await store.listPendingProgress(userId);
  let synced = 0;
  let discarded = 0;
  let failed = 0;

  for (const item of pending) {
    if (!item.userId) {
      await store.removePendingProgress(item.bookId, item.updatedAt);
      discarded++;
      continue;
    }
    try {
      const remote = await fetchRemoteProgress(supabase, item.bookId);
      const { winner } = resolveProgressConflict(item, remote);

      if (winner === "local") {
        await saveRemoteProgress(supabase, {
          userId: item.userId,
          bookId: item.bookId,
          chapter: item.chapter,
          anchor: item.anchor,
          updatedAt: item.updatedAt,
        });
        await store.removePendingProgress(item.bookId, item.updatedAt);
        synced++;
      } else {
        await store.removePendingProgress(item.bookId, item.updatedAt);
        discarded++;
      }
    } catch (error) {
      console.warn(`Deferred progress sync for ${item.bookId}:`, error?.message ?? error);
      failed++;
    }
  }

  return { synced, discarded, failed };
}

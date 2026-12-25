import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { filterBooks } from "../src/library/book-filter.js";
import { pickContinueReading, renderContinueCard } from "../src/library/continue-reading.js";
import { createBookGrid } from "../src/library/book-grid.js";
import { friendlyAuthError } from "../src/library/auth-errors.js";
import { createProgressSaver, loadLocalPosition } from "../src/reader/progress-sync.js";

describe("library helpers", () => {
  it("filters books case-insensitively by title or author", () => {
    const books = [
      { id: "1", title: "Dune", author: "Frank Herbert" },
      { id: "2", title: "The Hobbit", author: "J.R.R. Tolkien" },
    ];
    expect(filterBooks(books, "tolkien")).toHaveLength(1);
    expect(filterBooks(books, "  DUNE ")).toHaveLength(1);
    expect(filterBooks(books, "")).toHaveLength(2);
  });

  it("picks the most recently updated book and renders safely", () => {
    const books = [
      { id: "1", title: "Older", author: "A", chapter_count: 5 },
      { id: "2", title: "Newer", author: "B", chapter_count: 3 },
    ];
    const progress = {
      "1": { book_id: "1", chapter: 1, updated_at: "2026-01-01T00:00:00Z" },
      "2": { book_id: "2", chapter: 99, updated_at: "2026-02-01T00:00:00Z" },
    };
    const pick = pickContinueReading(books, progress);
    expect(pick?.book.id).toBe("2");

    const el = document.createElement("div");
    renderContinueCard(el, pick, null);
    expect(el.hidden).toBe(false);
    expect(el.textContent).toContain("Chapter 3 of 3");
  });

  it("renders books with nullable format or zero chapters without throwing", () => {
    const container = document.createElement("div");
    const onDelete = vi.fn();
    const grid = createBookGrid(container, { onOpen: vi.fn(), onDelete, onChangeCover: vi.fn() });
    grid.render(
      [{ id: "b1", title: "Mystery", author: null, format: null, chapter_count: 0 }],
      { b1: { chapter: 0, anchor: 0 } },
    );
    expect(container.querySelector(".book-card")).toBeTruthy();

    // Two-step delete confirmation
    const delBtn = () => container.querySelector('[data-action="delete"]');
    delBtn().click();
    expect(delBtn().textContent).toBe("Sure?");
    expect(onDelete).not.toHaveBeenCalled();

    delBtn().click();
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it("translates Supabase auth errors into friendly copy", () => {
    expect(friendlyAuthError("Invalid login credentials")).toContain("don’t match");
    expect(friendlyAuthError("User already registered")).toContain("already has a library card");
    expect(friendlyAuthError("Custom message")).toBe("Custom message");
  });
});

describe("progress-sync", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("saves locally by bookId and flushes pending remote sync immediately", () => {
    const data = new Map();
    const store = { get: (k, fb) => (data.has(k) ? data.get(k) : fb), set: (k, v) => data.set(k, v) };
    const upsert = vi.fn().mockResolvedValue({ data: null, error: null });
    const supabase = { from: () => ({ upsert }) };
    const book = { title: "Same Title", author: "Same Author" };

    const saver = createProgressSaver({ store, book, remote: { supabase, userId: "u1", bookId: "id-1" } });
    saver.save({ chapter: 2, anchor: 10 });

    const local = loadLocalPosition(store, book, "id-1");
    expect(local).toMatchObject({ chapter: 2, anchor: 10 });
    expect(typeof local.updated_at).toBe("string");
    expect(upsert).not.toHaveBeenCalled();

    saver.flush();
    expect(upsert).toHaveBeenCalledOnce();
    expect(upsert.mock.calls[0][0]).toMatchObject({ user_id: "u1", book_id: "id-1", chapter: 2, anchor: 10 });

    // Flushing again or advancing timers should not double-send.
    vi.advanceTimersByTime(1000);
    expect(upsert).toHaveBeenCalledOnce();
  });
});

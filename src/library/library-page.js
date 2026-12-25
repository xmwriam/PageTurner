/** Entry point of the library page (index.html): sign in, add books, browse the shelves, open or remove books. */
import "../styles/library.css";
import { $ } from "../lib/dom.js";
import { localStore } from "../lib/local-store.js";
import { isConfigured } from "../config.js";
import { getSupabase } from "../lib/supabase-client.js";
import { offlineStore } from "../lib/offline-db.js";
import { isOnline, registerServiceWorker, watchConnectivity } from "../lib/pwa.js";
import { flushProgressQueue, mergeProgressWithPending } from "../lib/sync-queue.js";
import { showToast } from "../lib/toast.js";
import { toCoverJpeg } from "../lib/image.js";
import { listBooks, listProgress, deleteBook, fetchCoverUrls, replaceCover } from "../lib/books-api.js";
import { setupAuth } from "./auth-view.js";
import { bindAccountMenu } from "./account-menu.js";
import { createBookGrid } from "./book-grid.js";
import { filterBooks } from "./book-filter.js";
import { pickContinueReading, renderContinueCard } from "./continue-reading.js";
import { bindDropZone } from "./drop-zone.js";
import { uploadFiles } from "./upload.js";

const SUPPORTED_FILE = /\.(epub|pdf)$/i;
const LAST_USER_KEY = "library:lastUser";
const openBook = (bookId) => (location.href = `reader.html#book=${bookId}`);

function main() {
  registerServiceWorker();
  if (!isConfigured) {
    $("#fatal-error").textContent =
      "Supabase isn’t configured. Copy .env.example to .env.local, fill it in, then restart the dev server.";
    return;
  }

  const supabase = getSupabase();
  const setStatus = (text) => ($("#upload-status").textContent = text);

  // Everything the page shows is drawn from this one object by render().
  const state = { userId: null, books: [], progress: {}, coverUrls: {}, cachedBookIds: new Set(), query: "" };
  let bookWaitingForCover = null;
  let uploading = false;
  const account = bindAccountMenu({ button: $("#account-btn"), menu: $("#account-menu") });

  const grid = createBookGrid($("#book-grid"), {
    onOpen: openBook,
    onDelete: removeBook,
    onChangeCover(book) {
      bookWaitingForCover = book;
      $("#cover-input").click();
    },
  });

  function render() {
    const hasBooks = state.books.length > 0;
    const visible = filterBooks(state.books, state.query);

    grid.render(visible, state.progress, state.coverUrls, state.cachedBookIds);
    $("#book-count").textContent = hasBooks ? `${state.books.length} ${state.books.length === 1 ? "book" : "books"}` : "";
    $("#empty-hint").hidden = hasBooks;
    $("#search-input").hidden = !hasBooks;
    $("#no-match").hidden = !hasBooks || visible.length > 0;
    $("#no-match").textContent = `No books match “${state.query.trim()}”.`;

    const pick = pickContinueReading(state.books, state.progress);
    renderContinueCard($("#continue-card"), pick, pick && state.coverUrls[pick.book.id]);
  }

  function clearLibraryState({ wipeOffline = false } = {}) {
    state.books = [];
    state.progress = {};
    state.coverUrls = {};
    state.cachedBookIds = new Set();
    state.query = "";
    bookWaitingForCover = null;
    $("#search-input").value = "";
    setStatus("");
    if (wipeOffline) {
      localStore.set(LAST_USER_KEY, null);
      offlineStore.clearAll().catch(() => {});
    }
    render();
  }

  async function refresh() {
    if (!state.userId) return;
    const [cachedBookIds, pending] = await Promise.all([
      offlineStore.listCachedBookIds(state.userId),
      offlineStore.listPendingProgress(state.userId),
    ]);
    state.cachedBookIds = cachedBookIds;

    if (isOnline()) {
      try {
        await flushProgressQueue({ supabase, store: offlineStore, userId: state.userId });
        const [books, remoteProgress, remainingPending] = await Promise.all([
          listBooks(supabase),
          listProgress(supabase),
          offlineStore.listPendingProgress(state.userId),
        ]);
        const progress = mergeProgressWithPending(remoteProgress, remainingPending);
        state.books = books;
        state.progress = progress;
        state.coverUrls = await fetchCoverUrls(supabase, books);
        await offlineStore.cacheShelf(state.userId, { books, progress });
        setStatus("");
        render();
        return;
      } catch (error) {
        const cachedShelf = await offlineStore.getCachedShelf(state.userId);
        if (cachedShelf) {
          state.books = cachedShelf.books;
          state.progress = mergeProgressWithPending(cachedShelf.progress, pending);
          state.coverUrls = {};
          setStatus("Offline mode — showing saved shelves");
          render();
          return;
        }
        setStatus(`Couldn’t load your books: ${error.message}`);
        return;
      }
    }

    const cachedShelf = await offlineStore.getCachedShelf(state.userId);
    if (cachedShelf) {
      state.books = cachedShelf.books;
      state.progress = mergeProgressWithPending(cachedShelf.progress, pending);
      state.coverUrls = {};
      setStatus("Offline mode — showing saved shelves");
      render();
    } else {
      setStatus("You’re offline. Reconnect once to cache your shelves.");
    }
  }

  async function removeBook(book) {
    try {
      await deleteBook(supabase, book);
      await offlineStore.deleteCachedBook(book.id);
      showToast(`Removed “${book.title}”`);
    } catch (error) {
      showToast(`Couldn’t delete: ${error.message}`);
    }
    await refresh();
  }

  function setUploading(busy) {
    uploading = busy;
    $("#upload-btn").disabled = busy;
    $("#empty-upload-btn").disabled = busy;
  }

  async function addFiles(files) {
    if (!state.userId) return;
    if (uploading) {
      showToast("Please wait for the current upload to finish.");
      return;
    }
    const supported = files.filter((file) => SUPPORTED_FILE.test(file.name));
    if (supported.length < files.length) showToast("Only EPUB and PDF files can be added.");
    if (supported.length === 0) return;

    setUploading(true);
    try {
      await uploadFiles({
        files: supported,
        supabase,
        userId: state.userId,
        onStatus: setStatus,
        onBookAdded: async (book) => {
          await refresh();
          showToast(`Added “${book.title}”`);
        },
        onFailed: (fileName, message) => showToast(`${fileName}: ${message}`, 5000),
      });
    } finally {
      setUploading(false);
    }
  }

  async function changeCover(file) {
    const book = bookWaitingForCover;
    bookWaitingForCover = null;
    if (!file || !book || !state.userId) return;

    const cover = await toCoverJpeg(file);
    if (!cover) return showToast("Couldn’t read that picture. Try a JPEG or PNG.");
    try {
      await replaceCover(supabase, state.userId, book, cover);
      showToast("Cover updated");
      await refresh();
    } catch (error) {
      showToast(error.message, 5000);
    }
  }

  setupAuth({
    supabase,
    async onSession(session, event) {
      if (event === "SIGNED_OUT") {
        state.userId = null;
        account.showFor(null);
        $("#auth-section").hidden = false;
        $("#library-section").hidden = true;
        clearLibraryState({ wipeOffline: true });
        return;
      }

      // If reloading offline after a token expired, allow browsing cached shelves for the last signed-in user.
      let effectiveUser = session ? { userId: session.user.id, email: session.user.email } : null;
      if (!effectiveUser && !isOnline()) {
        const lastUser = localStore.get(LAST_USER_KEY, null);
        if (lastUser?.userId && (await offlineStore.getCachedShelf(lastUser.userId))) {
          effectiveUser = lastUser;
        }
      }

      if (session) localStore.set(LAST_USER_KEY, { userId: session.user.id, email: session.user.email });

      const nextUserId = effectiveUser?.userId ?? null;
      const userChanged = nextUserId !== state.userId;
      state.userId = nextUserId;
      account.showFor(effectiveUser?.email ?? null);
      $("#auth-section").hidden = Boolean(effectiveUser);
      $("#library-section").hidden = !effectiveUser;

      if (!effectiveUser) {
        if (userChanged) clearLibraryState({ wipeOffline: false });
        return;
      }
      if (userChanged) {
        setStatus(isOnline() ? "Loading your shelves…" : "Loading saved offline shelves…");
        setTimeout(refresh, 0); // never await Supabase calls inside the auth callback
      }
    },
  });

  // ---- buttons and input ---------------------------------------------------------------------
  const chooseFiles = () => !uploading && $("#file-input").click();
  $("#upload-btn").addEventListener("click", chooseFiles);
  $("#empty-upload-btn").addEventListener("click", chooseFiles);
  $("#file-input").addEventListener("change", (event) => {
    const files = [...event.target.files];
    event.target.value = "";
    addFiles(files);
  });
  $("#cover-input").addEventListener("change", (event) => {
    const [file] = event.target.files;
    event.target.value = "";
    changeCover(file);
  });
  $("#search-input").addEventListener("input", (event) => {
    state.query = event.target.value;
    render();
  });
  const continueCard = $("#continue-card");
  continueCard.addEventListener("click", (event) => {
    const bookId = event.target.closest("[data-id]")?.dataset.id;
    if (bookId) openBook(bookId);
  });
  continueCard.addEventListener("error", (event) => event.target.tagName === "IMG" && event.target.remove(), true);

  bindDropZone({
    overlay: $("#drop-overlay"),
    onFiles: addFiles,
    isEnabled: () => Boolean(state.userId) && !uploading,
  });

  watchConnectivity({
    async onOnline() {
      if (!state.userId) return;
      const { synced } = await flushProgressQueue({ supabase, store: offlineStore, userId: state.userId });
      if (synced > 0) showToast(`Back online · synced ${synced} ${synced === 1 ? "book" : "books"}`);
      await refresh();
    },
    onOffline() {
      if (state.userId) showToast("You’re offline — books marked Offline remain readable");
    },
  });
}

main();

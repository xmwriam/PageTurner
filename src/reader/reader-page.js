/**
 * Entry point of the reader page (reader.html). It creates the pieces and connects them;
 * the real logic lives in the small modules imported below.
 *
 *   how a page turn happens:   keyboard / tap / phone  ->  reader.next()  ->  session moves  ->  view redraws
 *   how the phone gets there:  pairing host  ->  command handler  ->  the same reader / preferences actions
 */
import "../styles/reader.css";
import { $ } from "../lib/dom.js";
import { localStore } from "../lib/local-store.js";
import { readUrlParam } from "../lib/url-params.js";
import { showToast } from "../lib/toast.js";
import { getSupabase } from "../lib/supabase-client.js";
import { offlineStore } from "../lib/offline-db.js";
import { isOnline, registerServiceWorker, watchConnectivity } from "../lib/pwa.js";
import { flushProgressQueue, resolveProgressConflict } from "../lib/sync-queue.js";
import { config, isConfigured } from "../config.js";
import { createPreferences, BRIGHTNESS_STEP } from "./preferences.js";
import { createPageView } from "./page-view.js";
import { createReaderController } from "./reader-controller.js";
import { createProgressSaver, loadLocalPosition } from "./progress-sync.js";
import { createAutoTurn, AUTO_LIMITS } from "./auto-turn.js";
import { createKeepAwake } from "./keep-awake.js";
import { createCommandHandler } from "./remote-commands.js";
import { createPairingHost } from "./pairing-host.js";
import { createPairingPanel } from "./pairing-panel.js";
import { createSettingsPanel } from "./settings-panel.js";
import { createPopovers } from "./popovers.js";
import { createFullscreen } from "./fullscreen.js";
import { describeRemoteChange } from "./remote-presence.js";
import { createWelcomeScreen } from "./welcome-screen.js";
import { bindReaderInput } from "./input.js";
import { loadLibraryBook, readBookFile, SignInRequiredError } from "./book-loader.js";
import { createSampleBook } from "./sample-book.js";

const KEEP_AWAKE_CHECK_MS = 30_000;
const AWAKE_TEXT = {
  awake: "☀ staying awake",
  unsupported: "⚠ may sleep: open via localhost or https",
  idle: "idle: sleep allowed",
  pending: "",
  off: "",
};

function main() {
  registerServiceWorker();
  const supabase = isConfigured ? getSupabase() : null;
  let activeUserId = null;

  // ---- display settings and the screen -------------------------------------------------------
  const prefs = createPreferences({ store: localStore });
  const view = createPageView({
    pageEl: $("#page"),
    measureEl: $("#measure"),
    chapterListEl: $("#chapter-list"),
    runningHeadEl: $("#running-head"),
    whereEl: $("#where"),
    percentEl: $("#percent"),
    fillEl: $("#progress-fill"),
  });

  // These pieces refer to each other, so they are created in a fixed order and only call each
  // other later (when the person does something), never while being created.
  let pairing = null;
  let remotesBefore = 0; // lets us notice when the first phone joins
  const reader = createReaderController({ view, onPageShown: () => pairing?.pushState() });

  const keepAwake = createKeepAwake({
    isInUse: () => (pairing?.state.remotes ?? 0) > 0 || autoTurn.state.on,
    onStatusChange: (status) => ($("#awake").textContent = AWAKE_TEXT[status]),
  });

  const autoTurn = createAutoTurn({
    turn: () => {
      keepAwake.markActive(); // auto-turning counts as activity: the book is being read
      reader.next();
    },
    isAtEnd: () => reader.isAtEnd,
    canStart: () => reader.isOpen,
    onChange: (state) => {
      settings.renderAuto(state);
      keepAwake.tick();
      pairing?.pushState();
    },
  });

  const settings = createSettingsPanel({ prefs, autoTurn });
  settings.renderAuto(autoTurn.state);

  prefs.onChange((state, changed) => {
    settings.render(state);
    if (changed === "size" || changed === "width") reader.repaginate();
    pairing?.pushState();
  });
  prefs.apply();

  // Full screen changes how big the page area is, so the text has to be split into pages again.
  const fullscreen = createFullscreen({ button: $("#fullscreen-btn"), onLayoutChange: () => reader.repaginate() });

  const popovers = createPopovers([
    { button: $("#settings-btn"), panel: $("#settings-panel") },
    { button: $("#chapters-btn"), panel: $("#chapters-panel") },
  ]);

  // ---- the phone remote ----------------------------------------------------------------------
  const handleCommand = createCommandHandler({
    next: reader.next,
    prev: reader.prev,
    zoomIn: () => prefs.changeSize(1),
    zoomOut: () => prefs.changeSize(-1),
    chapterNext: () => reader.chapterStep(1),
    chapterPrev: () => reader.chapterStep(-1),
    cycleTheme: prefs.cycleTheme,
    toggleAuto: autoTurn.toggle,
    autoSlower: () => autoTurn.adjust(AUTO_LIMITS.step),
    autoFaster: () => autoTurn.adjust(-AUTO_LIMITS.step),
    brightUp: () => prefs.changeBrightness(BRIGHTNESS_STEP),
    brightDown: () => prefs.changeBrightness(-BRIGHTNESS_STEP),
    onActivity: () => keepAwake.markActive(),
  });

  /** What the phone shows: book, current page, progress, auto-turn and brightness. */
  function readerStateForRemote() {
    const status = reader.describe();
    if (!status) return null;
    const { on, seconds } = autoTurn.state;
    return { title: status.bookTitle, where: status.where, pct: `${status.percent}%`, auto: on, secs: seconds, bright: prefs.state.brightness };
  }

  if (supabase) {
    pairing = createPairingHost({
      supabase,
      getReaderState: readerStateForRemote,
      onCommand: handleCommand,
      onChange: (state) => {
        panel.render(state);
        $("#pair-btn").textContent = state.remotes > 0 ? "Remote connected ✓" : "Pair a phone remote";
        keepAwake.tick();

        // The dialog has done its job once a phone joins: close it and say so.
        const change = describeRemoteChange(remotesBefore, state.remotes);
        remotesBefore = state.remotes;
        if (change === "connected") {
          panel.close();
          showToast("Remote connected ✓");
        } else if (change === "disconnected") {
          showToast("Remote disconnected");
        }
      },
    });
  }
  const panel = createPairingPanel({
    host: pairing,
    unavailableReason: supabase ? null : "Add your Supabase settings (see .env.example) to pair a remote.",
    remoteBaseUrl: config.remoteBaseUrl,
  });
  $("#pair-btn").addEventListener("click", () => {
    popovers.closeAll();
    panel.open();
    if (pairing?.state.phase === "idle") pairing.start();
  });

  // ---- opening books -------------------------------------------------------------------------
  const fileInput = $("#file-input");
  const welcome = createWelcomeScreen({
    onOpenFile: () => fileInput.click(),
    onSample: () => openBook(createSampleBook()),
  });

  function openBook(book, { saved = null, remote = null } = {}) {
    welcome.hide();
    document.title = `${book.title} · PageTurner`;
    const localSaved = loadLocalPosition(localStore, book, remote?.bookId ?? null);
    const initialPosition = resolveProgressConflict(localSaved, saved).progress;
    reader.open(book, {
      saved: initialPosition,
      saver: createProgressSaver({ store: localStore, book, remote, offline: remote ? offlineStore : null }),
    });
  }

  async function openFromLibrary(bookId) {
    welcome.showLoading();
    try {
      if (!supabase) throw new Error("Add your Supabase settings (see .env.example) first.");
      const { book, userId, saved, fromCache } = await loadLibraryBook(supabase, bookId);
      activeUserId = userId;
      openBook(book, { saved, remote: userId ? { supabase, userId, bookId } : null });
      if (fromCache && !isOnline()) showToast("Opened from offline cache");
    } catch (error) {
      if (error instanceof SignInRequiredError) {
        location.href = "./";
        return;
      }
      welcome.showError(error.message, { backLabel: "Back to library", onBack: () => (location.href = "./") });
    }
  }

  fileInput.addEventListener("change", async (event) => {
    const [file] = event.target.files;
    event.target.value = "";
    if (!file) return;
    try {
      openBook(await readBookFile(file));
    } catch (error) {
      const reading = reader.isOpen;
      welcome.showError(error.message, {
        backLabel: reading ? "Keep reading" : "Try again",
        onBack: reading ? welcome.hide : welcome.showStart,
      });
    }
  });

  // ---- buttons and input ---------------------------------------------------------------------
  $("#welcome-library-btn").addEventListener("click", () => (location.href = "./"));
  $("#fullscreen-btn").addEventListener("click", fullscreen.toggle);
  $("#chapter-list").addEventListener("click", (event) => {
    const chapter = event.target.closest("[data-index]");
    if (!chapter) return;
    reader.goToChapter(Number(chapter.dataset.index));
    popovers.closeAll();
  });

  bindReaderInput({
    pageEl: $("#page"),
    isBlocked: () => panel.isOpen || welcome.isVisible,
    canSwipe: { next: () => !reader.isAtEnd, prev: () => !reader.isAtStart },
    onActivity: () => keepAwake.markActive(),
    actions: {
      next: reader.next,
      prev: reader.prev,
      zoomIn: () => prefs.changeSize(1),
      zoomOut: () => prefs.changeSize(-1),
      repaginate: reader.repaginate,
      toggleFullscreen: fullscreen.toggle,
      escape: () => (panel.isOpen ? panel.close() : popovers.closeAll()),
    },
  });

  // Web fonts load asynchronously; once ready, re-measure so pages match the final metrics.
  document.fonts?.ready.then(() => reader.repaginate());

  // Flush queued progress before leaving the page, and re-check wake lock when the tab returns.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") reader.flushProgress();
    keepAwake.tick();
  });
  window.addEventListener("pagehide", () => reader.flushProgress());
  $("#library-link").addEventListener("click", () => reader.flushProgress());
  setInterval(() => keepAwake.tick(), KEEP_AWAKE_CHECK_MS);

  watchConnectivity({
    async onOnline() {
      if (!supabase) return;
      const { synced } = await flushProgressQueue({ supabase, store: offlineStore, userId: activeUserId });
      if (synced > 0) showToast("Back online · reading progress synced");
    },
    onOffline() {
      showToast("Offline · progress will sync when you reconnect");
    },
  });

  // ---- start ---------------------------------------------------------------------------------
  const bookId = readUrlParam("book");
  if (bookId) openFromLibrary(bookId);
}

main();

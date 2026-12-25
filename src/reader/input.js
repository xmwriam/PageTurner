/** Keyboard, mouse edge-clicks, touch swipes, and window resizing. */
import { debounce } from "../lib/debounce.js";

const NEXT_KEYS = new Set(["ArrowRight", "PageDown", " "]);
const PREV_KEYS = new Set(["ArrowLeft", "PageUp"]);
const TAP_ZONE = 0.3; // the outer 30% on each side of the page turns it (desktop mouse clicks)
const SWIPE_MIN_PX = 45; // minimum horizontal travel for a touch swipe
const SWIPE_RATIO = 1.3; // horizontal movement must clearly exceed vertical (scrolling)
const SWIPE_MAX_MS = 800; // ignore slow drags / text-selection holds
const TOUCH_CLICK_IGNORE_MS = 700; // ignore the synthetic click that follows a touch tap
const RESIZE_DELAY_MS = 150;
const isPlainKey = (event) => !event.ctrlKey && !event.metaKey && !event.altKey;
const isEditableTarget = (target) =>
  Boolean(target?.isContentEditable || target?.closest?.("input, textarea, select"));

/**
 * Classifies a touch gesture from start -> end as a horizontal page swipe, or null if it was
 * a tap, vertical scroll, or slow drag. Exported for testing.
 * @param {{ x: number, y: number, time: number }} start
 * @param {{ x: number, y: number, time: number }} end
 * @returns {"next" | "prev" | null}
 */
export function detectSwipe(start, end) {
  if (!start || !end) return null;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const dt = end.time - start.time;
  if (dt < 0 || dt > SWIPE_MAX_MS) return null;
  if (Math.abs(dx) < SWIPE_MIN_PX) return null;
  if (Math.abs(dx) <= Math.abs(dy) * SWIPE_RATIO) return null;
  return dx < 0 ? "next" : "prev";
}

/**
 * @param {{
 *   pageEl: HTMLElement,
 *   actions: {
 *     next: Function, prev: Function, zoomIn: Function, zoomOut: Function, repaginate: Function,
 *     toggleFullscreen: Function, escape: Function
 *   },
 *   isBlocked?: () => boolean,
 *   onActivity?: Function
 * }} options
 */
export function bindReaderInput({ pageEl, actions, isBlocked = () => false, onActivity = () => {} }) {
  document.addEventListener("keydown", (event) => {
    onActivity();
    if (event.key === "Escape") {
      actions.escape();
      return;
    }
    if (isBlocked() || !isPlainKey(event) || isEditableTarget(event.target)) return;
    // Let Space activate a focused button or link instead of turning the page behind it.
    if (event.key === " " && event.target?.closest?.("button, a, [role='button']")) return;

    if (NEXT_KEYS.has(event.key)) {
      event.preventDefault();
      actions.next();
    } else if (PREV_KEYS.has(event.key)) {
      event.preventDefault();
      actions.prev();
    } else if (event.key === "+" || event.key === "=") {
      actions.zoomIn();
    } else if (event.key === "-") {
      actions.zoomOut();
    } else if (event.key === "f" || event.key === "F") {
      actions.toggleFullscreen();
    }
  });

  document.addEventListener("pointerdown", onActivity);

  // Touch navigation: swipe left -> next page, swipe right -> previous page (no tap-to-turn).
  let touchStart = null;
  let lastTouchTime = -Infinity;

  pageEl.addEventListener(
    "touchstart",
    (event) => {
      lastTouchTime = Date.now();
      onActivity();
      if (isBlocked() || event.touches.length !== 1) {
        touchStart = null;
        return;
      }
      const [touch] = event.touches;
      touchStart = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    },
    { passive: true },
  );

  pageEl.addEventListener(
    "touchmove",
    (event) => {
      if (event.touches.length !== 1) touchStart = null; // cancel on multi-touch / pinch-zoom
    },
    { passive: true },
  );

  pageEl.addEventListener(
    "touchcancel",
    () => {
      touchStart = null;
      lastTouchTime = Date.now();
    },
    { passive: true },
  );

  pageEl.addEventListener(
    "touchend",
    (event) => {
      lastTouchTime = Date.now();
      const start = touchStart;
      touchStart = null;
      if (!start || isBlocked() || event.changedTouches.length !== 1) return;
      if (window.getSelection?.().toString()) return; // don't turn the page while selecting text

      const [touch] = event.changedTouches;
      const direction = detectSwipe(start, { x: touch.clientX, y: touch.clientY, time: Date.now() });
      if (direction === "next") actions.next();
      else if (direction === "prev") actions.prev();
    },
    { passive: true },
  );

  // Desktop mouse navigation: click the left/right edges. Ignored for touch taps.
  pageEl.addEventListener("click", (event) => {
    if (isBlocked()) return;
    if (event.pointerType === "touch" || Date.now() - lastTouchTime < TOUCH_CLICK_IGNORE_MS) return;
    if (window.getSelection?.().toString()) return; // don't turn the page while selecting text
    const bounds = pageEl.getBoundingClientRect();
    const position = (event.clientX - bounds.left) / bounds.width;
    if (position < TAP_ZONE) actions.prev();
    else if (position > 1 - TAP_ZONE) actions.next();
  });

  window.addEventListener("resize", debounce(actions.repaginate, RESIZE_DELAY_MS));
}

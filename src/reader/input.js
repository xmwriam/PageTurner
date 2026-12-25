/** Keyboard, mouse edge-clicks, interactive touch swipes, and window resizing. */
import { debounce } from "../lib/debounce.js";

const NEXT_KEYS = new Set(["ArrowRight", "PageDown", " "]);
const PREV_KEYS = new Set(["ArrowLeft", "PageUp"]);
const TAP_ZONE = 0.3; // the outer 30% on each side of the page turns it (desktop mouse clicks)
const DRAG_LOCK_PX = 8; // movement before deciding between horizontal swipe and vertical scroll
const SWIPE_FLICK_VELOCITY = 0.45; // px/ms: quick flick commits even with shorter distance
const SWIPE_FLICK_MIN_PX = 24;
const SWIPE_DISTANCE_SHARE = 0.22; // dragging past 22% of the page width commits the turn
const SWIPE_DISTANCE_MIN_PX = 48;
const RUBBER_BAND_MAX_PX = 72;
const SLIDE_OUT_MS = 135;
const SLIDE_IN_MS = 220;
const SNAP_BACK_MS = 250;
const SWIPE_HAPTIC_MS = 8;
const TOUCH_CLICK_IGNORE_MS = 700; // ignore the synthetic click that follows a touch tap
const RESIZE_DELAY_MS = 150;
const EASE_OUT = "cubic-bezier(0.25, 0.8, 0.35, 1)";
const EASE_SPRING = "cubic-bezier(0.22, 1, 0.36, 1)";

const isPlainKey = (event) => !event.ctrlKey && !event.metaKey && !event.altKey;
const isEditableTarget = (target) =>
  Boolean(target?.isContentEditable || target?.closest?.("input, textarea, select"));
const prefersReducedMotion = () => Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

/**
 * Decides whether a completed horizontal drag commits a page turn, based on distance or flick speed.
 * Exported for testing.
 * @param {{ dx: number, vx: number, width: number }} drag
 * @returns {"next" | "prev" | null}
 */
export function classifySwipe({ dx, vx, width }) {
  const distance = Math.abs(dx);
  const threshold = Math.max(SWIPE_DISTANCE_MIN_PX, (width || 360) * SWIPE_DISTANCE_SHARE);
  const isFlick = Math.abs(vx) >= SWIPE_FLICK_VELOCITY && distance >= SWIPE_FLICK_MIN_PX && Math.sign(vx) === Math.sign(dx);
  if (distance < threshold && !isFlick) return null;
  return dx < 0 ? "next" : "prev";
}

/**
 * Applies rubber-band resistance when dragging past the first or last page of the book.
 * Exported for testing.
 */
export function dampedOffset(dx, canMove) {
  if (canMove) return dx;
  const sign = Math.sign(dx);
  return sign * Math.min(RUBBER_BAND_MAX_PX, Math.abs(dx) * 0.25);
}

/**
 * @param {{
 *   pageEl: HTMLElement,
 *   actions: {
 *     next: Function, prev: Function, zoomIn: Function, zoomOut: Function, repaginate: Function,
 *     toggleFullscreen: Function, escape: Function
 *   },
 *   canSwipe?: { next: () => boolean, prev: () => boolean },
 *   isBlocked?: () => boolean,
 *   onActivity?: Function
 * }} options
 */
export function bindReaderInput({
  pageEl,
  actions,
  canSwipe = { next: () => true, prev: () => true },
  isBlocked = () => false,
  onActivity = () => {},
}) {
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

  // ---- interactive touch swipe (live finger tracking, velocity flick, spring snap/slide) -----
  let drag = null;
  let lastTouchTime = -Infinity;
  let animTimer = null;
  let pendingSwap = null;

  function clearPageStyles() {
    if (!pageEl.style) return;
    pageEl.style.transition = "";
    pageEl.style.transform = "";
    pageEl.style.opacity = "";
    pageEl.style.willChange = "";
  }

  /** If the user starts a rapid second flick mid-animation, commit the pending turn right away. */
  function finishPendingAnimation() {
    clearTimeout(animTimer);
    animTimer = null;
    if (pendingSwap) {
      const swap = pendingSwap;
      pendingSwap = null;
      swap();
    }
    clearPageStyles();
  }

  function applyDragVisual(dx, width) {
    if (!pageEl.style) return;
    const canMove = dx < 0 ? canSwipe.next() : canSwipe.prev();
    const offset = dampedOffset(dx, canMove);
    const fade = canMove ? Math.max(0.45, 1 - Math.abs(offset) / ((width || 360) * 1.35)) : 1;
    pageEl.style.willChange = "transform, opacity";
    pageEl.style.transition = "none";
    pageEl.style.transform = `translate3d(${offset}px, 0, 0)`;
    pageEl.style.opacity = String(fade);
  }

  function snapBack() {
    if (!pageEl.style || prefersReducedMotion()) return clearPageStyles();
    pageEl.style.transition = `transform ${SNAP_BACK_MS}ms ${EASE_SPRING}, opacity ${SNAP_BACK_MS}ms ease`;
    pageEl.style.transform = "translate3d(0, 0, 0)";
    pageEl.style.opacity = "1";
    animTimer = setTimeout(clearPageStyles, SNAP_BACK_MS);
  }

  function animateTurn(direction, width) {
    const turnAction = direction === "next" ? actions.next : actions.prev;
    if (!pageEl.style || prefersReducedMotion()) {
      clearPageStyles();
      turnAction();
      return;
    }

    const travel = Math.max(120, Math.round((width || 360) * 0.34));
    const exitX = direction === "next" ? -travel : travel;
    const enterX = -exitX * 0.75;

    // 1. Finish gliding the current page out from wherever the finger released it.
    pageEl.style.willChange = "transform, opacity";
    pageEl.style.transition = `transform ${SLIDE_OUT_MS}ms ${EASE_OUT}, opacity ${SLIDE_OUT_MS}ms ease-out`;
    pageEl.style.transform = `translate3d(${exitX}px, 0, 0)`;
    pageEl.style.opacity = "0";

    pendingSwap = () => turnAction();

    animTimer = setTimeout(() => {
      const swap = pendingSwap;
      pendingSwap = null;
      swap?.();

      // 2. Position the newly rendered page on the incoming side and glide it smoothly into place.
      pageEl.style.transition = "none";
      pageEl.style.transform = `translate3d(${enterX}px, 0, 0)`;
      pageEl.style.opacity = "0.25";
      void pageEl.offsetWidth; // flush initial position before animating to center

      pageEl.style.transition = `transform ${SLIDE_IN_MS}ms ${EASE_SPRING}, opacity ${SLIDE_IN_MS}ms ease-out`;
      pageEl.style.transform = "translate3d(0, 0, 0)";
      pageEl.style.opacity = "1";
      animTimer = setTimeout(clearPageStyles, SLIDE_IN_MS);
    }, SLIDE_OUT_MS);
  }

  pageEl.addEventListener(
    "touchstart",
    (event) => {
      lastTouchTime = Date.now();
      onActivity();
      finishPendingAnimation();
      if (isBlocked() || event.touches.length !== 1) {
        drag = null;
        return;
      }
      const [touch] = event.touches;
      const now = Date.now();
      drag = {
        startX: touch.clientX,
        startY: touch.clientY,
        lastX: touch.clientX,
        lastTime: now,
        vx: 0,
        axis: null, // "horizontal" | "vertical" | null
        width: pageEl.getBoundingClientRect().width || 360,
      };
    },
    { passive: true },
  );

  pageEl.addEventListener(
    "touchmove",
    (event) => {
      if (!drag) return;
      if (event.touches.length !== 1 || isBlocked() || window.getSelection?.().toString()) {
        if (drag.axis === "horizontal") snapBack();
        drag = null;
        return;
      }
      const [touch] = event.touches;
      const dx = touch.clientX - drag.startX;
      const dy = touch.clientY - drag.startY;

      if (!drag.axis) {
        if (Math.abs(dx) < DRAG_LOCK_PX && Math.abs(dy) < DRAG_LOCK_PX) return;
        drag.axis = Math.abs(dx) > Math.abs(dy) * 1.1 ? "horizontal" : "vertical";
      }
      if (drag.axis !== "horizontal") return;

      const now = Date.now();
      const dt = now - drag.lastTime;
      if (dt > 0) {
        const instantVx = (touch.clientX - drag.lastX) / dt;
        drag.vx = drag.vx * 0.35 + instantVx * 0.65; // smooth out noisy touch samples
        drag.lastX = touch.clientX;
        drag.lastTime = now;
      }
      applyDragVisual(dx, drag.width);
    },
    { passive: true },
  );

  pageEl.addEventListener(
    "touchcancel",
    () => {
      lastTouchTime = Date.now();
      if (drag?.axis === "horizontal") snapBack();
      drag = null;
    },
    { passive: true },
  );

  pageEl.addEventListener(
    "touchend",
    (event) => {
      lastTouchTime = Date.now();
      const active = drag;
      drag = null;
      if (!active || isBlocked() || event.changedTouches.length !== 1) {
        if (active?.axis === "horizontal") snapBack();
        return;
      }
      if (window.getSelection?.().toString()) {
        if (active.axis === "horizontal") snapBack();
        return;
      }

      const [touch] = event.changedTouches;
      const dx = touch.clientX - active.startX;
      const dy = touch.clientY - active.startY;
      // Fast single-frame flicks can go straight from touchstart -> touchend with no touchmove.
      const axis = active.axis ?? (Math.abs(dx) > Math.abs(dy) * 1.1 ? "horizontal" : "vertical");
      if (axis !== "horizontal") return;

      const elapsed = Math.max(1, Date.now() - active.lastTime);
      const vx = active.axis ? active.vx : dx / elapsed;
      const direction = classifySwipe({ dx, vx, width: active.width });
      const canMove = direction === "next" ? canSwipe.next() : direction === "prev" ? canSwipe.prev() : false;

      if (direction && canMove) {
        navigator.vibrate?.(SWIPE_HAPTIC_MS);
        animateTurn(direction, active.width);
      } else {
        snapBack();
      }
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

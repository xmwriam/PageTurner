/** Keyboard, tapping the page edges, and window resizing. */
import { debounce } from "../lib/debounce.js";

const NEXT_KEYS = new Set(["ArrowRight", "PageDown", " "]);
const PREV_KEYS = new Set(["ArrowLeft", "PageUp"]);
const TAP_ZONE = 0.3; // the outer 30% on each side of the page turns it
const RESIZE_DELAY_MS = 150;
const isPlainKey = (event) => !event.ctrlKey && !event.metaKey && !event.altKey;
const isEditableTarget = (target) =>
  Boolean(target?.isContentEditable || target?.closest?.("input, textarea, select"));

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

  pageEl.addEventListener("click", (event) => {
    if (window.getSelection().toString()) return; // don't turn the page while selecting text
    const bounds = pageEl.getBoundingClientRect();
    const position = (event.clientX - bounds.left) / bounds.width;
    if (position < TAP_ZONE) actions.prev();
    else if (position > 1 - TAP_ZONE) actions.next();
  });

  window.addEventListener("resize", debounce(actions.repaginate, RESIZE_DELAY_MS));
}

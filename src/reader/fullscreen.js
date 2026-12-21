/**
 * Real full screen: the browser hides its own tabs and address bar, and our floating buttons fade
 * away until the mouse moves. (Esc leaves full screen; the browser handles that key itself.)
 * The look in full screen is done by CSS (`body.fullscreen` in reader.css).
 */

const REVEAL_MS = 2200;

/**
 * @param {{ button: HTMLElement, onLayoutChange?: () => void, root?: HTMLElement, body?: HTMLElement }} options
 *   `onLayoutChange` runs when the page area changes size, so the text can be re-paginated.
 */
export function createFullscreen({ button, onLayoutChange = () => {}, root = document.documentElement, body = document.body }) {
  // Some browsers (e.g. iPhone Safari) can't do full screen for web pages: hide the button there.
  const supported = Boolean(root.requestFullscreen && document.fullscreenEnabled);
  button.hidden = !supported;
  let hideTimer = null;

  async function toggle() {
    if (!supported) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await root.requestFullscreen();
    } catch {
      /* the browser refused (e.g. not triggered by a click): nothing to do */
    }
  }

  document.addEventListener("fullscreenchange", () => {
    const on = Boolean(document.fullscreenElement);
    clearTimeout(hideTimer);
    body.classList.toggle("fullscreen", on);
    body.classList.remove("reveal");
    button.textContent = on ? "⤡" : "⤢";
    button.setAttribute("aria-label", on ? "Exit full screen" : "Full screen");
    onLayoutChange();
  });

  function revealTemporarily() {
    if (!document.fullscreenElement) return;
    body.classList.add("reveal");
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => body.classList.remove("reveal"), REVEAL_MS);
  }

  // In full screen the buttons are invisible; moving the mouse, tapping, or tabbing reveals them.
  document.addEventListener("mousemove", revealTemporarily);
  document.addEventListener("touchstart", revealTemporarily, { passive: true });
  document.addEventListener("focusin", (event) => {
    if (document.fullscreenElement && event.target?.closest?.(".floating, .popover")) {
      clearTimeout(hideTimer);
      body.classList.add("reveal");
    }
  });

  return {
    toggle,
    get isSupported() {
      return supported;
    },
    get isOn() {
      return Boolean(document.fullscreenElement);
    },
  };
}

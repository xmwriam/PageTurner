/**
 * Focus mode hides the top and bottom bars so only the page is left (nice when the phone
 * does the work). Moving the mouse shows the bars again for a moment.
 * The hiding itself is done by CSS (`body.focus`, `body.focus.reveal` in reader.css).
 */

const REVEAL_MS = 2200;

/**
 * @param {{ root?: HTMLElement, button: HTMLElement, onLayoutChange?: () => void }} options
 *   `onLayoutChange` runs when the page area changes size, so the text can be re-paginated.
 */
export function createFocusMode({ root = document.body, button, onLayoutChange = () => {} }) {
  let on = false;
  let hideTimer = null;

  function set(next) {
    on = next;
    clearTimeout(hideTimer);
    root.classList.toggle("focus", on);
    root.classList.remove("reveal");
    button.textContent = on ? "Exit focus" : "Focus";
    onLayoutChange();
  }

  document.addEventListener("mousemove", () => {
    if (!on) return;
    root.classList.add("reveal");
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => root.classList.remove("reveal"), REVEAL_MS);
  });

  return {
    toggle: () => set(!on),
    exit: () => on && set(false),
    get isOn() {
      return on;
    },
  };
}

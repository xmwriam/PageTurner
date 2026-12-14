/**
 * Small panels that open from a button (reading settings, chapter list).
 * Only one is open at a time; a click anywhere else, or Esc, closes it.
 */

/** @param {{ button: HTMLElement, panel: HTMLElement }[]} pairs */
export function createPopovers(pairs) {
  function closeAll() {
    for (const { button, panel } of pairs) {
      panel.hidden = true;
      button.setAttribute("aria-expanded", "false");
    }
  }

  for (const { button, panel } of pairs) {
    button.setAttribute("aria-expanded", "false");
    button.addEventListener("click", () => {
      const wasOpen = !panel.hidden;
      closeAll();
      panel.hidden = wasOpen;
      button.setAttribute("aria-expanded", String(!wasOpen));
    });
  }

  document.addEventListener("click", (event) => {
    const inside = pairs.some(({ button, panel }) => button.contains(event.target) || panel.contains(event.target));
    if (!inside) closeAll();
  });

  return {
    closeAll,
    get isOpen() {
      return pairs.some(({ panel }) => !panel.hidden);
    },
  };
}

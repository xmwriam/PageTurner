/** Collapses runs of whitespace (including newlines) into single spaces. */
export const normalizeSpace = (text) => text.replace(/\s+/g, " ").trim();

/** Gives the browser a moment to repaint, so progress messages show during long loops. */
export const nextTick = () => new Promise((resolve) => setTimeout(resolve));

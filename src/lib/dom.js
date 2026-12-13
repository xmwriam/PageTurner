/** Tiny DOM helpers shared by all pages. */

/** querySelector that fails loudly, so a typo in an id is caught immediately instead of later. */
export function $(selector, root = document) {
  const element = root.querySelector(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
}

const HTML_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Use for any text that goes into innerHTML (book titles come from uploaded files!). */
export const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);

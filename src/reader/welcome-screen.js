/** The full-screen start page of the reader: choose a book, a loading message, or an error. */
import { $ } from "../lib/dom.js";

export function createWelcomeScreen({ onOpenFile, onSample }) {
  const root = $("#welcome");
  const sections = { start: $("#welcome-start"), loading: $("#welcome-loading"), error: $("#welcome-error") };
  let onBack = () => {};

  function showSection(name) {
    root.hidden = false;
    for (const [key, element] of Object.entries(sections)) element.hidden = key !== name;
  }

  $("#welcome-open-btn").addEventListener("click", onOpenFile);
  $("#welcome-sample-btn").addEventListener("click", onSample);
  $("#welcome-back-btn").addEventListener("click", () => onBack());

  return {
    showStart: () => showSection("start"),
    showLoading: () => showSection("loading"),
    hide: () => (root.hidden = true),
    get isVisible() {
      return !root.hidden;
    },
    /** @param {{ backLabel: string, onBack: () => void }} options what the button under the message does */
    showError(message, { backLabel, onBack: handler }) {
      $("#welcome-error-text").textContent = message;
      $("#welcome-back-btn").textContent = backLabel;
      onBack = handler;
      showSection("error");
    },
  };
}

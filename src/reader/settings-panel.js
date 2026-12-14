/** The "Aa" panel: text size, page width, theme, brightness and auto-turn. It only wires buttons to actions. */
import { $ } from "../lib/dom.js";
import { AUTO_LIMITS } from "./auto-turn.js";
import { BRIGHTNESS_STEP } from "./preferences.js";

/**
 * @param {{ prefs: ReturnType<import("./preferences.js").createPreferences>,
 *           autoTurn: ReturnType<import("./auto-turn.js").createAutoTurn> }} options
 */
export function createSettingsPanel({ prefs, autoTurn }) {
  const widthButtons = [...document.querySelectorAll("[data-width]")];
  const themeButtons = [...document.querySelectorAll("[data-theme-index]")];

  $("#zoom-out-btn").addEventListener("click", () => prefs.changeSize(-1));
  $("#zoom-in-btn").addEventListener("click", () => prefs.changeSize(1));
  $("#bright-down-btn").addEventListener("click", () => prefs.changeBrightness(-BRIGHTNESS_STEP));
  $("#bright-up-btn").addEventListener("click", () => prefs.changeBrightness(BRIGHTNESS_STEP));
  $("#auto-btn").addEventListener("click", autoTurn.toggle);
  $("#auto-slower-btn").addEventListener("click", () => autoTurn.adjust(AUTO_LIMITS.step));
  $("#auto-faster-btn").addEventListener("click", () => autoTurn.adjust(-AUTO_LIMITS.step));
  widthButtons.forEach((button) => button.addEventListener("click", () => prefs.setWidth(Number(button.dataset.width))));
  themeButtons.forEach((button) => button.addEventListener("click", () => prefs.setTheme(Number(button.dataset.themeIndex))));

  return {
    /** Shows the current display settings. */
    render(state) {
      $("#size-label").textContent = String(state.size);
      $("#bright-label").textContent = `${state.brightness}%`;
      widthButtons.forEach((button) => button.setAttribute("aria-pressed", String(Number(button.dataset.width) === state.width)));
      themeButtons.forEach((button) => button.setAttribute("aria-pressed", String(Number(button.dataset.themeIndex) === state.theme)));
    },
    /** Shows whether auto-turn is running, and how fast. */
    renderAuto({ on, seconds }) {
      $("#auto-btn").textContent = `${on ? "On" : "Off"} · ${seconds} s`;
      $("#auto-btn").setAttribute("aria-pressed", String(on));
    },
  };
}

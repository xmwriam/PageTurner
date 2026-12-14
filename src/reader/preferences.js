/**
 * The reader's display settings (text size, width, theme, brightness).
 * They are saved in the browser and applied as CSS variables on the page.
 */

export const THEMES = ["auto", "light", "sepia", "dark"];
export const THEME_LABELS = ["Auto", "Paper", "Sepia", "Night"];
export const WIDTHS = [
  { ch: 48, label: "Narrow" },
  { ch: 60, label: "Medium" },
  { ch: 74, label: "Wide" },
];
export const BRIGHTNESS_STEP = 10;

const LIMITS = { size: [15, 36], brightness: [30, 100] };
const DEFAULTS = { size: 21, theme: 0, width: 1, brightness: 100 };

const clamp = (value, [min, max]) => Math.min(max, Math.max(min, value));

/** Saved data could be old or damaged; fall back to defaults for anything unusable. */
function sanitize(saved) {
  const merged = { ...DEFAULTS, ...saved };
  return {
    size: clamp(Number(merged.size) || DEFAULTS.size, LIMITS.size),
    brightness: clamp(Number(merged.brightness) || DEFAULTS.brightness, LIMITS.brightness),
    theme: THEMES[merged.theme] ? merged.theme : DEFAULTS.theme,
    width: WIDTHS[merged.width] ? merged.width : DEFAULTS.width,
  };
}

/**
 * @param {{ store: { get: Function, set: Function }, root?: HTMLElement, key?: string }} options
 */
export function createPreferences({ store, root = document.documentElement, key = "reader:prefs" }) {
  const state = sanitize(store.get(key, {}));
  const listeners = new Set();

  /** Writes the settings to the page and notifies listeners. `changed` names what just changed. */
  function apply(changed = null) {
    root.style.setProperty("--fs", `${state.size}px`);
    root.style.setProperty("--w", String(WIDTHS[state.width].ch));
    root.style.setProperty("--dim", String((100 - state.brightness) / 100)); // darkness of the dimming overlay
    if (THEMES[state.theme] === "auto") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", THEMES[state.theme]);

    store.set(key, state);
    listeners.forEach((listener) => listener({ ...state }, changed));
  }

  function change(name, value) {
    state[name] = value;
    apply(name);
  }

  return {
    get state() {
      return { ...state };
    },
    themeName: () => THEMES[state.theme],
    widthLabel: () => WIDTHS[state.width].label,
    changeSize: (delta) => change("size", clamp(state.size + delta, LIMITS.size)),
    changeBrightness: (delta) => change("brightness", clamp(state.brightness + delta, LIMITS.brightness)),
    cycleWidth: () => change("width", (state.width + 1) % WIDTHS.length),
    cycleTheme: () => change("theme", (state.theme + 1) % THEMES.length),
    setWidth: (index) => WIDTHS[index] && change("width", index),
    setTheme: (index) => THEMES[index] && change("theme", index),
    onChange: (listener) => listeners.add(listener),
    apply: () => apply(null),
  };
}

/** Turns pages by itself every few seconds, for hands-free reading. */

export const AUTO_LIMITS = Object.freeze({ min: 5, max: 120, step: 5, initial: 30 });

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * @param {{
 *   turn: () => void,           called every interval
 *   isAtEnd: () => boolean,     auto-turn switches itself off at the end of the book
 *   canStart?: () => boolean,   e.g. there must be a book open
 *   onChange?: (state: { on: boolean, seconds: number }) => void
 * }} options
 */
export function createAutoTurn({ turn, isAtEnd, canStart = () => true, onChange = () => {} }) {
  let on = false;
  let seconds = AUTO_LIMITS.initial;
  let timer = null;

  function tick() {
    if (isAtEnd()) setOn(false);
    else turn();
  }

  function restartTimer() {
    clearInterval(timer);
    timer = on ? setInterval(tick, seconds * 1000) : null;
  }

  function setOn(wanted) {
    if (wanted && !canStart()) return;
    on = wanted;
    restartTimer();
    onChange({ on, seconds });
  }

  return {
    get state() {
      return { on, seconds };
    },
    setOn,
    toggle: () => setOn(!on),
    /** Positive = slower (more seconds per page), negative = faster. */
    adjust(deltaSeconds) {
      seconds = clamp(seconds + deltaSeconds, AUTO_LIMITS.min, AUTO_LIMITS.max);
      restartTimer();
      onChange({ on, seconds });
    },
  };
}

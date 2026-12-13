/**
 * Translates commands arriving from the phone into reader actions.
 * To add a new remote button: add its name to COMMAND (shared/pairing-protocol.js),
 * add an action here, and add a button with data-command="..." in remote.html.
 */
import { COMMAND } from "../shared/pairing-protocol.js";

/**
 * @param {{
 *   next: Function, prev: Function, zoomIn: Function, zoomOut: Function,
 *   chapterNext: Function, chapterPrev: Function, cycleTheme: Function,
 *   toggleAuto: Function, autoSlower: Function, autoFaster: Function,
 *   brightUp: Function, brightDown: Function,
 *   onActivity?: Function
 * }} actions
 * @returns {(command: unknown) => boolean} true if the command was recognised and run
 */
export function createCommandHandler(actions) {
  const table = {
    [COMMAND.NEXT]: actions.next,
    [COMMAND.PREV]: actions.prev,
    [COMMAND.ZOOM_IN]: actions.zoomIn,
    [COMMAND.ZOOM_OUT]: actions.zoomOut,
    [COMMAND.CHAPTER_NEXT]: actions.chapterNext,
    [COMMAND.CHAPTER_PREV]: actions.chapterPrev,
    [COMMAND.THEME]: actions.cycleTheme,
    [COMMAND.AUTO_TOGGLE]: actions.toggleAuto,
    [COMMAND.AUTO_SLOWER]: actions.autoSlower,
    [COMMAND.AUTO_FASTER]: actions.autoFaster,
    [COMMAND.BRIGHT_UP]: actions.brightUp,
    [COMMAND.BRIGHT_DOWN]: actions.brightDown,
  };

  return function handleCommand(command) {
    // Anything can arrive over the network, so only run commands we know by name.
    if (typeof command !== "string" || !Object.hasOwn(table, command)) return false;
    actions.onActivity?.();
    table[command]();
    return true;
  };
}

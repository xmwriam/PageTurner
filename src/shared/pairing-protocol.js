/**
 * The agreement between the reader (laptop) and the remote (phone).
 * Both sides import this file, so they can never disagree about names or formats.
 *
 * How pairing works:
 *   1. The reader makes a long random SECRET and joins a realtime channel named after it.
 *   2. The QR code carries the secret. A 6-character CODE is stored in the database as a
 *      one-time shortcut for typing (it maps to the secret, works once, expires in 10 minutes).
 *   3. The remote joins the same channel and sends COMMANDs; the reader sends back its STATE.
 */

/** 32 symbols with no 0/O/1/I, so codes are easy to read aloud and type. 256 % 32 === 0, so no bias. */
export const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 6;
export const SECRET_LENGTH = 26; // 26 symbols x 5 bits = 130 bits: unguessable

/** A pairing session ends by itself after this long (the reader must start a new one). */
export const SESSION_TTL_MS = 4 * 60 * 60 * 1000;

/** Message types sent over the channel. */
export const EVENT = Object.freeze({
  COMMAND: "cmd", // remote -> reader
  STATE: "state", // reader -> remote
});

/** Everything the remote can ask the reader to do. The values appear in remote.html as data-command="...". */
export const COMMAND = Object.freeze({
  NEXT: "next",
  PREV: "prev",
  ZOOM_IN: "zoomIn",
  ZOOM_OUT: "zoomOut",
  CHAPTER_NEXT: "chapterNext",
  CHAPTER_PREV: "chapterPrev",
  THEME: "theme",
  AUTO_TOGGLE: "autoToggle",
  AUTO_SLOWER: "autoSlower",
  AUTO_FASTER: "autoFaster",
  BRIGHT_UP: "brightUp",
  BRIGHT_DOWN: "brightDown",
});

/**
 * What the reader tells the remote after every change.
 * @typedef {{ title: string, where: string, pct: string, auto: boolean, secs: number, bright: number }} ReaderState
 */

export const READER_PRESENCE_KEY = "reader";
export const REMOTE_PRESENCE_PREFIX = "remote-";

export const channelName = (secret) => `pair:${secret}`;

function randomString(length) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join("");
}

export const generateCode = () => randomString(CODE_LENGTH);
export const generateSecret = () => randomString(SECRET_LENGTH);
export const newRemoteKey = () => REMOTE_PRESENCE_PREFIX + randomString(6).toLowerCase();

/** Turns whatever the person typed ("abc-234 ") into the canonical form ("ABC234"). */
export const normalizeCode = (raw) => String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const hasValidCodeLength = (code) => code.length === CODE_LENGTH;

/** Counts how many remotes are in the channel, given the channel's presence state. */
export const countRemotes = (presenceState) =>
  Object.keys(presenceState).filter((key) => key.startsWith(REMOTE_PRESENCE_PREFIX)).length;

export const hasReader = (presenceState) => READER_PRESENCE_KEY in presenceState;

/**
 * The link the QR code points to. The secret travels after the "#" because browsers keep
 * that part through redirects and never send it to the server.
 */
export function buildRemoteUrl({ secret, baseUrl, currentHref }) {
  const base = baseUrl ? baseUrl.replace(/\/?$/, "/") : currentHref;
  const url = new URL("remote.html", base);
  url.hash = `s=${secret}`;
  return url;
}

/** True for addresses that only exist on the laptop itself (a phone can't open them). */
export const isLocalhost = (hostname) => /^(localhost|127\.|\[::1\])/.test(hostname);

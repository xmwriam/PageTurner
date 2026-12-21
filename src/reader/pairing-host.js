/**
 * The reader's side of pairing: opens the private channel, keeps count of connected remotes,
 * receives their commands and sends back the reader's state (page, progress, ...).
 * See shared/pairing-protocol.js for the overall design.
 */
import {
  EVENT,
  READER_PRESENCE_KEY,
  SESSION_TTL_MS,
  channelName,
  countRemotes,
  generateCode,
  generateSecret,
} from "../shared/pairing-protocol.js";

const MAX_CODE_ATTEMPTS = 5;

/**
 * Stores a short typing code for the secret in the database.
 * @returns {Promise<string>} the code, or "" when codes are unavailable (the QR still works)
 */
export async function registerCode(supabase, secret) {
  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
    const code = generateCode();
    const { error } = await supabase.rpc("create_pairing", { p_code: code, p_secret: secret });
    if (!error) return code;
    // "duplicate" means this code is already taken: draw another. Anything else won't fix itself.
    if (!/duplicate|unique|exists/i.test(error.message)) {
      console.warn("create_pairing failed:", error.message);
      return "";
    }
  }
  return "";
}

const idleState = (notice = null) => ({ phase: "idle", code: "", secret: "", remotes: 0, error: null, notice });

/**
 * State phases: "idle" -> "connecting" -> "ready" (or "error").
 *
 * @param {{
 *   supabase: object,
 *   getReaderState: () => (import("../shared/pairing-protocol.js").ReaderState | null),
 *   onCommand: (command: unknown) => void,
 *   onChange: (state: ReturnType<typeof idleState>) => void
 * }} options
 */
export function createPairingHost({ supabase, getReaderState, onCommand, onChange }) {
  let channel = null;
  let state = idleState();
  let generation = 0; // identifies the current session, so late callbacks from old ones are ignored
  let expiryTimer = null;

  function update(patch) {
    state = { ...state, ...patch };
    onChange(state);
  }

  /** Tells the remote what the reader looks like right now. */
  function pushState() {
    const readerState = getReaderState();
    if (!channel || !readerState) return;
    channel.send({ type: "broadcast", event: EVENT.STATE, payload: readerState });
  }

  function stop(notice = null) {
    generation++;
    clearTimeout(expiryTimer);
    if (channel) supabase.removeChannel(channel);
    channel = null;
    state = idleState(notice);
    onChange(state);
  }

  async function start() {
    stop();
    const session = generation;
    const isCurrent = () => session === generation;
    update({ phase: "connecting" });

    const secret = generateSecret();
    const code = await registerCode(supabase, secret);
    if (!isCurrent()) return; // stopped or restarted while we were waiting for the database

    channel = supabase.channel(channelName(secret), { config: { presence: { key: READER_PRESENCE_KEY } } });
    channel
      .on("broadcast", { event: EVENT.COMMAND }, ({ payload }) => onCommand(payload?.cmd))
      .on("presence", { event: "sync" }, () => {
        if (!isCurrent()) return;
        update({ remotes: countRemotes(channel.presenceState()) });
        pushState();
      });

    expiryTimer = setTimeout(() => stop("Pairing expired after 4 hours. Start a new one."), SESSION_TTL_MS);
    update({ secret, code });

    channel.subscribe(async (status, error) => {
      if (!isCurrent()) return;
      console.debug("realtime status:", status, error ?? "");
      if (status === "SUBSCRIBED") {
        await channel.track({ role: "reader" });
        if (isCurrent()) update({ phase: "ready", error: null });
      } else {
        update({ phase: "error", error: `Can’t reach Supabase (${status}). Check your Supabase URL and key.` });
      }
    });
  }

  return {
    get state() {
      return state;
    },
    start,
    stop: () => stop(),
    pushState,
  };
}

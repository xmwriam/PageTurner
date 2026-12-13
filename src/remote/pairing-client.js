/**
 * The phone's side of pairing: exchange a typed code for the channel secret (or use the one in
 * the QR link), join the channel, send commands and receive the reader's state.
 * See shared/pairing-protocol.js for the overall design.
 */
import {
  EVENT,
  channelName,
  hasReader,
  hasValidCodeLength,
  newRemoteKey,
  normalizeCode,
} from "../shared/pairing-protocol.js";

/** An error whose message can be shown directly to the person using the remote. */
export class PairingError extends Error {
  name = "PairingError";
}

/**
 * Exchanges a typed code for the channel secret. A code works only once and expires after 10 minutes.
 * @returns {Promise<string>} the secret
 */
export async function claimSecret(supabase, rawCode) {
  const code = normalizeCode(rawCode);
  if (!hasValidCodeLength(code)) throw new PairingError("Enter the 6-character code.");

  const { data, error } = await supabase.rpc("claim_pairing", { p_code: code });
  if (error) {
    throw new PairingError(
      /claim_pairing/.test(error.message)
        ? "Pairing isn’t set up yet: run the Supabase migrations (see the README)."
        : `Couldn’t check the code: ${error.message}`,
    );
  }
  if (!data) {
    throw new PairingError("That code isn’t valid. It may have expired or been used already. Press New code on the reader.");
  }
  return data;
}

/**
 * Joins the reader's channel.
 * @param {{
 *   supabase: object, secret: string,
 *   onLinkChange: (link: { status: string | null, readerPresent: boolean }) => void,
 *   onReaderState: (state: import("../shared/pairing-protocol.js").ReaderState) => void
 * }} options
 * @returns {{ send: (command: string) => void, close: () => void }}
 */
export function connectToReader({ supabase, secret, onLinkChange, onReaderState }) {
  const channel = supabase.channel(channelName(secret), { config: { presence: { key: newRemoteKey() } } });
  let closed = false;
  let status = null;

  const report = () => {
    if (!closed) onLinkChange({ status, readerPresent: hasReader(channel.presenceState()) });
  };

  channel
    .on("presence", { event: "sync" }, report)
    .on("broadcast", { event: EVENT.STATE }, ({ payload }) => payload && !closed && onReaderState(payload))
    .subscribe(async (newStatus, error) => {
      console.debug("realtime status:", newStatus, error ?? "");
      status = newStatus;
      if (newStatus === "SUBSCRIBED" && !closed) await channel.track({ role: "remote" });
      report();
    });

  return {
    send: (command) => channel.send({ type: "broadcast", event: EVENT.COMMAND, payload: { cmd: command } }),
    close() {
      closed = true;
      supabase.removeChannel(channel);
    },
  };
}

/** Turns the connection details into the little status pill on the remote. */
export function describeLink({ status, readerPresent }) {
  if (readerPresent) return { text: "Connected to reader", good: true };
  if (status === "SUBSCRIBED") return { text: "Server OK, but no reader with this code", good: false };
  if (status) return { text: `Can’t reach Supabase (${status}). Check your Supabase settings.`, good: false };
  return { text: "Connecting to server…", good: false };
}

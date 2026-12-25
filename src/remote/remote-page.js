/**
 * Entry point of the phone remote (remote.html).
 * Two screens: "join" (type a code) and "pad" (the buttons). Scanning the QR skips straight to the pad.
 */
import "../styles/remote.css";
import { $ } from "../lib/dom.js";
import { readUrlParam } from "../lib/url-params.js";
import { getSupabase } from "../lib/supabase-client.js";
import { registerServiceWorker } from "../lib/pwa.js";
import { isConfigured } from "../config.js";
import { claimSecret, connectToReader, describeLink, PairingError } from "./pairing-client.js";
import { createScreenAwake } from "./screen-awake.js";

const HAPTIC_MS = 12;

function main() {
  registerServiceWorker();
  const supabase = isConfigured ? getSupabase() : null;
  const screenAwake = createScreenAwake();
  let link = null; // the live connection to the reader, once joined

  const showJoinMessage = (text) => ($("#join-message").textContent = text);

  function showScreen(name) {
    $("#join-section").hidden = name !== "join";
    $("#pad-section").hidden = name !== "pad";
  }

  function showLink(details) {
    const { text, good } = describeLink(details);
    const pill = $("#link-pill");
    pill.textContent = text;
    pill.classList.toggle("good", good);
  }

  /** Shows what the reader reported: where we are, auto-turn and brightness. */
  function showReaderState({ title, where, pct, auto, secs, bright }) {
    $("#book-title").textContent = title ?? "";
    $("#where").textContent = where ?? "";
    $("#percent").textContent = pct ?? "";
    const autoButton = $("#auto-btn");
    autoButton.textContent = `Auto ${auto ? "■" : "▶"} ${secs ?? 30}s`;
    autoButton.classList.toggle("on", Boolean(auto));
    if (bright) $("#brightness-label").textContent = `Brightness ${bright}%`;
  }

  function connect(secret) {
    link?.close();
    link = connectToReader({ supabase, secret, onLinkChange: showLink, onReaderState: showReaderState });
    showLink({ status: null, readerPresent: false });
    showScreen("pad");
    screenAwake.start();
    history.replaceState(null, "", `#s=${secret}`); // reloading the page reconnects
  }

  async function joinWithCode(rawCode) {
    if (!supabase) return showJoinMessage("Add your Supabase settings (see .env.example) first.");
    const button = $("#connect-btn");
    if (button.disabled) return;
    button.disabled = true;
    showJoinMessage("Checking code…");
    try {
      connect(await claimSecret(supabase, rawCode));
      showJoinMessage("");
    } catch (error) {
      showJoinMessage(error instanceof PairingError ? error.message : "Couldn’t connect right now. Check your internet connection.");
    } finally {
      button.disabled = false;
    }
  }

  function leave() {
    link?.close();
    link = null;
    screenAwake.stop();
    $("#code-input").value = "";
    showScreen("join");
    history.replaceState(null, "", location.pathname);
  }

  // One handler for every button: each carries its command name in data-command.
  $("#pad-section").addEventListener("click", (event) => {
    const command = event.target.closest("[data-command]")?.dataset.command;
    if (!command || !link) return;
    navigator.vibrate?.(HAPTIC_MS);
    link.send(command);
  });

  $("#connect-btn").addEventListener("click", () => joinWithCode($("#code-input").value));
  $("#code-input").addEventListener("keydown", (event) => event.key === "Enter" && joinWithCode(event.target.value));
  $("#leave-btn").addEventListener("click", leave);

  // Opened from the QR code: the secret is in the address.
  const secretFromQr = readUrlParam("s");
  if (secretFromQr) {
    if (supabase) connect(secretFromQr);
    else showJoinMessage("Add your Supabase settings (see .env.example) first.");
  }
}

main();

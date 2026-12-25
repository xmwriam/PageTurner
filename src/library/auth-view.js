/**
 * The sign-in card. It has two modes, and switching is deliberately visible: the card turns over,
 * its title becomes "New library card", a second password field appears and the buttons change,
 * so nobody is left wondering whether "Get a card" did anything.
 */
import { $ } from "../lib/dom.js";
import { friendlyAuthError } from "./auth-errors.js";

const MIN_PASSWORD_LENGTH = 6;

const MODES = {
  "sign-in": {
    title: "Library card",
    sub: "Member",
    number: "No. 0001",
    intro: "Welcome back. Sign in to see your shelves on any device.",
    action: "Enter the library →",
    toggle: "New here? Get a card",
    passwordAutocomplete: "current-password",
  },
  "sign-up": {
    title: "New library card",
    sub: "Application",
    number: "No. pending",
    intro: "Fill in your card and your shelves are ready in a minute.",
    action: "Get my card →",
    toggle: "Already a member? Sign in",
    passwordAutocomplete: "new-password",
  },
};

/**
 * Wires up the card and reports every sign-in or sign-out.
 * @param {{ supabase: object, onSession: (session: object | null) => void }} options
 */
export function setupAuth({ supabase, onSession }) {
  const card = $("#auth-section");
  const form = $("#auth-form");
  let mode = "sign-in";
  let wasSignedIn = false;

  const showError = (text) => ($("#auth-error").textContent = text ? friendlyAuthError(text) : "");

  function setMode(next, { animate = true } = {}) {
    mode = next;
    const copy = MODES[mode];
    card.dataset.mode = mode;
    $("#card-title").textContent = copy.title;
    $("#card-sub").textContent = copy.sub;
    $("#card-number").textContent = copy.number;
    $("#card-intro").textContent = copy.intro;
    $("#auth-submit-btn").textContent = copy.action;
    $("#mode-toggle-btn").textContent = copy.toggle;
    $("#confirm-row").hidden = mode !== "sign-up";
    $("#password-input").autocomplete = copy.passwordAutocomplete;
    showError("");

    if (animate) {
      // restart the "card turns over" animation
      card.classList.remove("turn");
      void card.offsetWidth;
      card.classList.add("turn");
    }
  }

  function showForm() {
    form.hidden = false;
    $("#auth-done").hidden = true;
  }

  function showApplicationReceived(email) {
    $("#auth-done-email").textContent = email;
    form.hidden = true;
    $("#auth-done").hidden = false;
  }

  function validate(email, password, confirmation) {
    if (!email || password.length < MIN_PASSWORD_LENGTH) {
      return `Enter your email and a password of ${MIN_PASSWORD_LENGTH}+ characters.`;
    }
    if (mode === "sign-up" && password !== confirmation) return "The two secret words don’t match.";
    return "";
  }

  async function submit() {
    const email = $("#email-input").value.trim();
    const password = $("#password-input").value;
    const problem = validate(email, password, $("#confirm-input").value);
    showError(problem);
    if (problem) return;

    const button = $("#auth-submit-btn");
    button.disabled = true;
    button.textContent = "One moment…";
    try {
      if (mode === "sign-in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) showError(error.message);
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) showError(error.message);
        else if (!data.session) showApplicationReceived(email); // the email still has to be confirmed
      }
    } catch (error) {
      showError(error?.message || "Can’t reach the server. Check your internet connection.");
    } finally {
      button.disabled = false;
      button.textContent = MODES[mode].action;
    }
  }

  supabase.auth.onAuthStateChange((event, session) => {
    const signedIn = Boolean(session);
    if (!signedIn && wasSignedIn) {
      showForm();
      setMode("sign-in", { animate: false });
    }
    wasSignedIn = signedIn;
    onSession(session, event);
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    submit();
  });
  $("#mode-toggle-btn").addEventListener("click", () => setMode(mode === "sign-in" ? "sign-up" : "sign-in"));
  $("#auth-done-btn").addEventListener("click", () => {
    showForm();
    setMode("sign-in");
  });
  $("#sign-out-btn").addEventListener("click", () => supabase.auth.signOut());
}

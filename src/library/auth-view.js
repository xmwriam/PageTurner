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
  let mode = "sign-in";

  const showError = (text) => ($("#auth-error").textContent = text ? friendlyAuthError(text) : "");

  function setMode(next) {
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

    // restart the "card turns over" animation
    card.classList.remove("turn");
    void card.offsetWidth;
    card.classList.add("turn");
  }

  function showForm() {
    $("#auth-form").hidden = false;
    $("#auth-done").hidden = true;
  }

  function showApplicationReceived(email) {
    $("#auth-done-email").textContent = email;
    $("#auth-form").hidden = true;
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
    const label = button.textContent;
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
    } finally {
      button.disabled = false;
      button.textContent = label;
    }
  }

  supabase.auth.onAuthStateChange((_event, session) => {
    if (!session) {
      showForm();
      setMode("sign-in");
    }
    onSession(session);
  });

  $("#auth-submit-btn").addEventListener("click", submit);
  $("#mode-toggle-btn").addEventListener("click", () => setMode(mode === "sign-in" ? "sign-up" : "sign-in"));
  $("#auth-done-btn").addEventListener("click", () => {
    showForm();
    setMode("sign-in");
  });
  for (const id of ["#password-input", "#confirm-input"]) {
    $(id).addEventListener("keydown", (event) => event.key === "Enter" && submit());
  }
  $("#sign-out-btn").addEventListener("click", () => supabase.auth.signOut());
}

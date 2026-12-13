/** The sign-in / create-account form. */
import { $ } from "../lib/dom.js";
import { friendlyAuthError } from "./auth-errors.js";

const MIN_PASSWORD_LENGTH = 6;

/**
 * Wires up the form and reports every sign-in or sign-out.
 * @param {{ supabase: object, onSession: (session: object | null) => void }} options
 */
export function setupAuth({ supabase, onSession }) {
  const showError = (text) => ($("#auth-error").textContent = text && friendlyAuthError(text));

  supabase.auth.onAuthStateChange((_event, session) => {
    $("#user-email").textContent = session?.user.email ?? "";
    $("#sign-out-btn").hidden = !session;
    onSession(session);
  });

  async function submit(mode) {
    const email = $("#email-input").value.trim();
    const password = $("#password-input").value;
    showError("");
    if (!email || password.length < MIN_PASSWORD_LENGTH) {
      showError(`Enter your email and a password of ${MIN_PASSWORD_LENGTH}+ characters.`);
      return;
    }

    if (mode === "sign-in") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) showError(error.message);
      return;
    }
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) showError(error.message);
    else if (!data.session) showError("Check your email to confirm your account, then sign in.");
  }

  $("#sign-in-btn").addEventListener("click", () => submit("sign-in"));
  $("#sign-up-btn").addEventListener("click", () => submit("sign-up"));
  $("#password-input").addEventListener("keydown", (event) => event.key === "Enter" && submit("sign-in"));
  $("#sign-out-btn").addEventListener("click", () => supabase.auth.signOut());
}

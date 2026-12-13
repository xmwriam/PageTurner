/** Supabase's error messages are written for developers; these say the same thing kindly. */

const FRIENDLY_MESSAGES = [
  [/invalid login credentials/i, "That email and password don’t match. Check them, or get a library card (create an account)."],
  [/already (been )?registered|already exists/i, "That email already has a library card. Try signing in instead."],
  [/password should be at least/i, "Choose a longer password (at least 6 characters)."],
  [/valid email|invalid email|unable to validate email/i, "That doesn’t look like an email address."],
  [/email not confirmed/i, "Please confirm your email first: we sent you a link."],
  [/rate limit|too many requests/i, "Too many tries. Wait a minute and try again."],
  [/failed to fetch|network/i, "Can’t reach the server. Check your internet connection."],
];

export function friendlyAuthError(message) {
  const match = FRIENDLY_MESSAGES.find(([pattern]) => pattern.test(message));
  return match ? match[1] : message;
}

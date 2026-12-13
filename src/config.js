/**
 * Runtime settings, read from environment variables at build time (see .env.example).
 * Only variables starting with VITE_ are exposed to the browser.
 */
const env = import.meta.env;

/** People often paste the REST address; the client library wants the plain project URL. */
function normalizeSupabaseUrl(raw = "") {
  return raw.trim().replace(/\/rest\/v1\/?$/, "").replace(/\/+$/, "");
}

export const config = Object.freeze({
  supabaseUrl: normalizeSupabaseUrl(env.VITE_SUPABASE_URL),
  supabaseAnonKey: (env.VITE_SUPABASE_ANON_KEY ?? "").trim(),
  /** Optional: the address your phone should use to reach the reader (local development). */
  remoteBaseUrl: (env.VITE_REMOTE_BASE_URL ?? "").trim(),
});

const looksLikePlaceholder = (value) => value.includes("YOUR-");

export const isConfigured =
  Boolean(config.supabaseUrl && config.supabaseAnonKey) &&
  !looksLikePlaceholder(config.supabaseUrl) &&
  !looksLikePlaceholder(config.supabaseAnonKey);

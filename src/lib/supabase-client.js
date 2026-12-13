import { createClient } from "@supabase/supabase-js";
import { config, isConfigured } from "../config.js";

let client = null;

/** One shared Supabase client per page. Throws a readable error if the env vars are missing. */
export function getSupabase() {
  if (!isConfigured) {
    throw new Error("Supabase isn’t configured. Copy .env.example to .env.local and fill it in.");
  }
  client ??= createClient(config.supabaseUrl, config.supabaseAnonKey);
  return client;
}

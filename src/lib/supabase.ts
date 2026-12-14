import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getEnv } from "./env";

let client: SupabaseClient | undefined;

/**
 * Construct the privileged server client only when a handler actually needs it.
 * This keeps Next.js build-time route collection independent of user secrets.
 */
function getSupabase(): SupabaseClient {
  if (!client) {
    const config = getEnv();
    client = createClient(config.NEXT_PUBLIC_SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

/** Lazy proxy preserves the existing supabase.from(...)/storage API. */
export const supabase = new Proxy({} as SupabaseClient, {
  get(_target, property) {
    const value = Reflect.get(getSupabase(), property);
    return typeof value === "function" ? value.bind(getSupabase()) : value;
  },
});
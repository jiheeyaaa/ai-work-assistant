import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

let supabase: ReturnType<typeof createClient<Database>> | null = null;

export function getSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !publishableKey) return null;

  if (!supabase) {
    supabase = createClient<Database>(url, publishableKey);
  }

  return supabase;
}

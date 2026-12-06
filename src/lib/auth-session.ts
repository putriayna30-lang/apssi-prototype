import type { SupabaseClient } from "@supabase/supabase-js";

export async function clearStaleAuthSession(supabase: SupabaseClient): Promise<void> {
  try {
    await supabase.auth.signOut({ scope: "local" });
  } catch {
    // The local session may already be unavailable. Route guards will still treat
    // the user as signed out because auth.getUser/getSession returned no session.
  }
}

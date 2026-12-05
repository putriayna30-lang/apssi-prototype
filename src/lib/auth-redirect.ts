import { disciplineSupabase as supabase } from "@/integrations/supabase/discipline.types";

export function isSafeAuthRedirect(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.includes("\\") &&
    !value.split("").some((character) => character.charCodeAt(0) <= 0x1f)
  );
}

export function safeAuthRedirect(value: unknown): string {
  return isSafeAuthRedirect(value) ? value : "/account";
}

export async function resolveSmartRedirect(userId: string): Promise<string> {
  const today = new Date().toISOString().slice(0, 10);
  const officer = await supabase
    .from("apssi_officials")
    .select("id")
    .eq("user_id", userId)
    .eq("status", "active")
    .lte("tenure_start", today)
    .gte("tenure_end", today)
    .limit(1)
    .maybeSingle();
  if (officer.error) return "/account";
  if (officer.data) return "/apssi";

  const clubAdmin = await supabase
    .from("club_members")
    .select("id")
    .eq("user_id", userId)
    .in("role", ["admin", "owner", "staff"])
    .limit(1)
    .maybeSingle();
  if (clubAdmin.error) return "/account";
  if (clubAdmin.data) return "/ssb";

  const coach = await supabase
    .from("coach_apssi_profiles")
    .select("id")
    .eq("coach_user_id", userId)
    .limit(1)
    .maybeSingle();
  if (coach.error) return "/account";
  if (coach.data) return "/coach";

  const authResult = await supabase.auth.getUser();
  const isClubAdminContext =
    authResult.data.user?.id === userId &&
    authResult.data.user.user_metadata?.["role_context"] === "club_admin";
  if (isClubAdminContext) return "/ssb";

  const isCoachContext =
    authResult.data.user?.id === userId &&
    authResult.data.user.user_metadata?.["role_context"] === "coach";
  if (isCoachContext) return "/coach";

  const parent = await supabase
    .from("player_links")
    .select("id")
    .eq("user_id", userId)
    .eq("relation", "parent")
    .limit(1)
    .maybeSingle();
  if (parent.error) return "/account";
  if (parent.data) return "/parent";

  const referee = await supabase
    .from("referee_licenses")
    .select("id")
    .eq("referee_user_id", userId)
    .limit(1)
    .maybeSingle();
  if (referee.error) return "/account";
  if (referee.data) return "/referee";

  const organizer = await supabase
    .from("user_roles")
    .select("id")
    .eq("user_id", userId)
    .eq("role", "organizer")
    .limit(1)
    .maybeSingle();
  if (organizer.error) return "/account";
  if (organizer.data) return "/organizer";

  const associationAdmin = await supabase
    .from("user_roles")
    .select("id")
    .eq("user_id", userId)
    .eq("role", "admin")
    .limit(1)
    .maybeSingle();
  if (associationAdmin.error) return "/account";
  return associationAdmin.data ? "/association" : "/account";
}

export function authCallbackUrl(origin: string): string {
  return new URL("/auth/callback", origin).toString();
}

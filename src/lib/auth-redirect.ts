import { disciplineSupabase as supabase } from "@/integrations/supabase/discipline.types";

export function isSafeAuthRedirect(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.includes("\\") &&
    !/[\u0000-\u001f]/.test(value)
  );
}

export function safeAuthRedirect(value: unknown): string {
  return isSafeAuthRedirect(value) ? value : "/account";
}

export async function resolveSmartRedirect(userId: string): Promise<string> {
  const [authResult, coach, club, parent, referee] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("coach_apssi_profiles")
      .select("id")
      .eq("coach_user_id", userId)
      .limit(1)
      .maybeSingle(),
    supabase.from("club_members").select("id").eq("user_id", userId).limit(1).maybeSingle(),
    supabase
      .from("player_links")
      .select("id")
      .eq("user_id", userId)
      .eq("relation", "parent")
      .limit(1)
      .maybeSingle(),
    supabase
      .from("referee_licenses")
      .select("id")
      .eq("referee_user_id", userId)
      .limit(1)
      .maybeSingle(),
  ]);

  if ([coach, club, parent, referee].some((result) => result.error)) return "/account";
  if (coach.data) return "/coach";
  if (club.data) return "/ssb";
  if (parent.data) return "/parent";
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
    .eq("role", "association_admin" as "admin" | "coach" | "organizer")
    .limit(1)
    .maybeSingle();
  if (associationAdmin.error) return "/account";
  if (associationAdmin.data) return "/association";

  const isCoachContext =
    authResult.data.user?.id === userId && authResult.data.user.user_metadata?.["role_context"] === "coach";
  return isCoachContext ? "/coach" : "/account";
}

export function authCallbackUrl(origin: string): string {
  return new URL("/auth/callback", origin).toString();
}

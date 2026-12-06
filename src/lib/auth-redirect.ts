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

export const AUTH_REDIRECT_KEY = "bolaid.after-auth";

const roleHome: Record<string, string> = {
  apssi_officer: "/apssi",
  ssb: "/ssb",
  coach: "/coach",
  parent: "/parent",
  referee: "/referee",
  organizer: "/organizer",
  association: "/association",
  player: "/player",
  scout: "/scout",
};

const intentHome: Record<string, string> = {
  parent: "/parent",
  player: "/player",
  coach: "/coach",
  club_admin: "/ssb",
  referee: "/referee",
  scout: "/scout",
};

type RoleRpcClient = {
  rpc: (
    functionName: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

type OnboardingQueryClient = {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (column: string, value: string) => {
        maybeSingle: () => PromiseLike<{ data: unknown; error: { message: string } | null }>;
      };
    };
  };
};

export async function resolvePostAuthRedirect(
  userId: string,
  requestedTarget?: string,
): Promise<string> {
  const onboardingClient = supabase as unknown as OnboardingQueryClient;
  const onboarding = await onboardingClient
    .from("account_onboarding")
    .select("completed_at, selected_intent")
    .eq("user_id", userId)
    .maybeSingle();

  if (onboarding.error) return "/activate";
  const onboardingData = onboarding.data as
    | { completed_at?: string | null; selected_intent?: string | null }
    | null;
  if (!onboardingData?.completed_at) return "/activate";

  const target = isSafeAuthRedirect(requestedTarget) ? requestedTarget : undefined;
  if (target && !["/activate", "/auth", "/account"].includes(target)) return target;

  const smartDestination = await resolveSmartRedirect(userId);
  if (smartDestination !== "/account") return smartDestination;
  return intentHome[onboardingData.selected_intent ?? ""] ?? "/account";
}

export async function resolveSmartRedirect(userId: string): Promise<string> {
  const profile = await supabase
    .from("profiles")
    .select("preferences")
    .eq("id", userId)
    .maybeSingle();
  const preferences = profile.data?.preferences as Record<string, unknown> | undefined;
  const preferredRoles = [preferences?.["last_active_role"], preferences?.["default_role"]];
  if (!profile.error && preferredRoles.some((value) => typeof value === "string")) {
    const rpcClient = supabase as unknown as RoleRpcClient;
    const activeRolesResult = await rpcClient.rpc("get_user_active_roles", { p_user_id: userId });
    const availableRoles = (activeRolesResult.data as { roles?: unknown[] } | null)?.roles ?? [];
    if (!activeRolesResult.error) {
      for (const preferredRole of preferredRoles) {
        if (typeof preferredRole === "string" && availableRoles.includes(preferredRole)) {
          return roleHome[preferredRole] ?? "/account";
        }
      }
    }
  }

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

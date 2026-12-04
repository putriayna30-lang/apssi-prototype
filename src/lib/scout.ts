import { supabase } from "@/integrations/supabase/client";

export type ScoutTalentPoolFilters = {
  ageGroup?: string | null;
  position?: string | null;
  dominantFoot?: string | null;
  minMatches?: number;
};

export type ScoutTalent = {
  player_id: string;
  masked_football_id: string;
  initials: string;
  birth_year: number | null;
  age: number | null;
  category: string;
  position: string;
  dominant_foot: string | null;
  region: string;
  club_name: string;
  official_matches_count: number;
  goals_count: number;
  yellow_cards_count: number;
  red_cards_count: number;
  development_score: number | null;
  trend: string;
  is_in_watchlist: boolean;
  contact_request_status: "pending" | "approved" | "rejected" | null;
};

export function toPublicScoutTalent(talent: ScoutTalent): ScoutTalent {
  return {
    player_id: talent.player_id,
    masked_football_id: talent.masked_football_id,
    initials: talent.initials,
    birth_year: talent.birth_year,
    age: talent.age,
    category: talent.category,
    position: talent.position,
    dominant_foot: talent.dominant_foot,
    region: talent.region,
    club_name: talent.club_name,
    official_matches_count: talent.official_matches_count,
    goals_count: talent.goals_count,
    yellow_cards_count: talent.yellow_cards_count,
    red_cards_count: talent.red_cards_count,
    development_score: talent.development_score,
    trend: talent.trend,
    is_in_watchlist: talent.is_in_watchlist,
    contact_request_status: talent.contact_request_status,
  };
}

export type ScoutWatchlistEntry = {
  player_id: string;
  priority: "low" | "medium" | "high";
  notes: string;
  created_at: string;
  updated_at: string;
};

export type ScoutContactRequest = {
  id: string;
  player_id: string;
  purpose: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  responded_at: string | null;
  guardian_contact_email: string | null;
};

export type ParentScoutContactRequest = {
  request_id: string;
  player_id: string;
  scout_name: string;
  scout_organization: string;
  scout_license_number: string | null;
  scout_verified: boolean;
  purpose: string;
  message: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  responded_at: string | null;
};

export async function getParentScoutContactRequests(
  playerId: string,
): Promise<ParentScoutContactRequest[]> {
  const { data, error } = await (supabase as any).rpc("get_parent_scout_contact_requests", {
    p_player_id: playerId,
  });
  if (error) throw error;
  return (data ?? []) as ParentScoutContactRequest[];
}

export async function updateParentScoutingConsent(
  playerId: string,
  parentId: string,
  scoutingAllowed: boolean,
): Promise<void> {
  const { error } = await (supabase as any).from("player_consents").upsert(
    {
      player_id: playerId,
      parent_id: parentId,
      scouting_allowed: scoutingAllowed,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "player_id" },
  );
  if (error) throw error;
}

export function toScoutingTalentPoolRpcArgs(filters: ScoutTalentPoolFilters = {}) {
  return {
    p_age_group: filters.ageGroup ?? null,
    p_position: filters.position ?? null,
    p_dominant_foot: filters.dominantFoot ?? null,
    p_min_matches: filters.minMatches ?? 0,
  };
}

export async function getScoutingTalentPool(
  filters: ScoutTalentPoolFilters = {},
): Promise<ScoutTalent[]> {
  const { data, error } = await (supabase as any).rpc(
    "get_scouting_talent_pool",
    toScoutingTalentPoolRpcArgs(filters),
  );
  if (error) throw error;
  return (data ?? []) as ScoutTalent[];
}

export async function getScoutWatchlist(): Promise<ScoutWatchlistEntry[]> {
  const { data, error } = await (supabase as any)
    .from("scout_watchlists")
    .select("player_id, priority, notes, created_at, updated_at")
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as ScoutWatchlistEntry[];
}

export async function updateScoutWatchlist(
  playerId: string,
  priority: ScoutWatchlistEntry["priority"],
  notes: string,
): Promise<void> {
  const { data, error } = await (supabase as any)
    .from("scout_watchlists")
    .update({ priority, notes })
    .eq("player_id", playerId)
    .select("player_id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Pemain tidak lagi tersedia di watchlist.");
}

export async function getScoutContactRequests(): Promise<ScoutContactRequest[]> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error("Sesi scout tidak ditemukan.");

  const { data, error } = await (supabase as any)
    .from("scout_contact_requests")
    .select("id, player_id, purpose, status, created_at, responded_at, guardian_contact_email")
    .eq("scout_user_id", user.id)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as ScoutContactRequest[];
}

export async function toggleScoutWatchlist(
  playerId: string,
  priority: "low" | "medium" | "high" = "medium",
  notes = "",
): Promise<boolean> {
  const { data, error } = await (supabase as any).rpc("toggle_scout_watchlist", {
    p_player_id: playerId,
    p_priority: priority,
    p_notes: notes,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function requestScoutContact(
  playerId: string,
  purpose: string,
  message: string,
): Promise<string> {
  const { data, error } = await (supabase as any).rpc("request_scout_contact", {
    p_player_id: playerId,
    p_purpose: purpose,
    p_message: message,
  });
  if (error) throw error;
  return data as string;
}

export async function respondScoutContact(
  requestId: string,
  status: "approved" | "rejected",
  note = "",
): Promise<void> {
  const { error } = await (supabase as any).rpc("respond_scout_contact", {
    p_request_id: requestId,
    p_status: status,
    p_note: note,
  });
  if (error) throw error;
}

export function maskFootballId(footballId: string): string {
  const value = footballId.trim();
  const match = value.match(/^(IDN-FB-\d{4}-)(\d{6})$/i);
  if (match?.[1] && match[2]) return `${match[1]}••••${match[2].slice(-2)}`;
  if (value.length <= 2) return value ? "••••" : "";
  return `••••${value.slice(-2)}`;
}

export function extractInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  const firstInitial = Array.from(parts[0] ?? "")[0] ?? "";
  const lastInitial = parts.length > 1 ? Array.from(parts[parts.length - 1] ?? "")[0] ?? "" : "";
  return `${firstInitial}${lastInitial}`.toLocaleUpperCase("id-ID");
}

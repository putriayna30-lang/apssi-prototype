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

export async function getScoutingTalentPool(
  filters: ScoutTalentPoolFilters = {},
): Promise<ScoutTalent[]> {
  const { data, error } = await (supabase as any).rpc("get_scouting_talent_pool", {
    p_age_group: filters.ageGroup ?? null,
    p_position: filters.position ?? null,
    p_dominant_foot: filters.dominantFoot ?? null,
    p_min_matches: filters.minMatches ?? 0,
  });
  if (error) throw error;
  return (data ?? []) as ScoutTalent[];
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
  if (match) return `${match[1]}••••${match[2].slice(-2)}`;
  if (value.length <= 2) return value ? "••••" : "";
  return `••••${value.slice(-2)}`;
}

export function extractInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  const firstInitial = Array.from(parts[0])[0] ?? "";
  const lastInitial = parts.length > 1 ? Array.from(parts[parts.length - 1])[0] ?? "" : "";
  return `${firstInitial}${lastInitial}`.toLocaleUpperCase("id-ID");
}

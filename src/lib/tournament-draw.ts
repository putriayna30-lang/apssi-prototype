import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

export type CompetitionFormat =
  | "single_elimination"
  | "half_round_robin"
  | "full_round_robin"
  | "swiss_system"
  | "group_knockout";

export type DrawSettings = {
  group_count?: number;
  advancing_per_group?: number;
  has_third_place_match?: boolean;
  swiss_rounds?: number;
  group_match_reduction?: "standard" | "cross_pot";
};

export type DrawPairing = {
  homeTeam: string | null;
  awayTeam: string | null;
  stage: string;
  groupName: string | null;
  roundNumber: number;
  matchOrder: number;
};

export type TournamentDrawDetails = {
  draw: {
    id: string;
    format: string;
    total_teams: number;
    settings: Json;
    status: string;
    drawn_at: string;
  } | null;
  matches: Array<{
    id: string;
    home_team: string;
    away_team: string;
    stage: string;
    group_name: string | null;
    round_number: number;
    match_order: number | null;
    status: string;
    kickoff_at: string;
  }>;
};

export type RefereeAssignmentPolicy = {
  callerRole: string;
  authority: string;
  licenseStatus: string;
  licenseExpiryDate?: string | null;
  activeSanction: boolean;
  today?: string;
};

const defaultDrawSettings: Required<DrawSettings> = {
  group_count: 4,
  advancing_per_group: 2,
  has_third_place_match: true,
  swiss_rounds: 4,
  group_match_reduction: "standard",
};

const delegationError =
  "Penugasan wasit adalah wewenang eksklusif Asosiasi (PSSI). Turnamen ini tidak memiliki izin delegasi penugasan wasit.";

function shuffle<T>(values: T[], random: () => number): T[] {
  const shuffled = [...values];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    const current = shuffled.slice(index, index + 1);
    const replacement = shuffled.slice(swapIndex, swapIndex + 1);
    shuffled.splice(index, 1, ...replacement);
    shuffled.splice(swapIndex, 1, ...current);
  }
  return shuffled;
}

function validateTeams(teams: string[]): string[] {
  const cleaned = teams.map((team) => team.trim());
  if (cleaned.length < 2 || cleaned.some((team) => !team)) {
    throw new Error("Minimal dua tim dengan nama yang valid diperlukan untuk drawing.");
  }
  if (new Set(cleaned).size !== cleaned.length) {
    throw new Error("Nama tim pada drawing harus unik.");
  }
  return cleaned;
}

function roundRobinPairings(
  teams: string[],
  stage: string,
  groupName: string | null,
  firstMatchOrder: number,
): DrawPairing[] {
  const circle: Array<string | null> = [...teams];
  if (circle.length % 2 === 1) circle.push(null);
  const roundCount = circle.length - 1;
  const pairings: DrawPairing[] = [];

  for (let round = 1; round <= roundCount; round += 1) {
    for (let index = 0; index < circle.length / 2; index += 1) {
      const homeTeam = circle[index];
      const awayTeam = circle[circle.length - index - 1];
      if (homeTeam && awayTeam) {
        pairings.push({
          homeTeam,
          awayTeam,
          stage,
          groupName,
          roundNumber: round,
          matchOrder: firstMatchOrder + pairings.length,
        });
      }
    }
    circle.splice(1, circle.length - 1, circle[circle.length - 1] ?? null, ...circle.slice(1, -1));
  }

  return pairings;
}

function eliminationPairings(
  teams: string[],
  settings: Required<DrawSettings>,
): DrawPairing[] {
  let bracketSize = 1;
  while (bracketSize < teams.length) bracketSize *= 2;
  const rounds = Math.log2(bracketSize);
  let slots: Array<string | null> = [...teams, ...Array<string | null>(bracketSize - teams.length).fill(null)];
  const pairings: DrawPairing[] = [];

  for (let round = 1; round <= rounds; round += 1) {
    const nextSlots: Array<string | null> = [];
    const remainingRounds = rounds - round;
    const stage = remainingRounds === 0
      ? "final"
      : remainingRounds === 1
        ? "semi_final"
        : remainingRounds === 2
          ? "quarter_final"
          : remainingRounds === 3
            ? "round_of_16"
            : "round_of_32";

    for (let index = 0; index < slots.length; index += 2) {
      const homeTeam = slots[index];
      const awayTeam = slots[index + 1];
      if (homeTeam && awayTeam) {
        pairings.push({
          homeTeam,
          awayTeam,
          stage,
          groupName: null,
          roundNumber: round,
          matchOrder: pairings.length + 1,
        });
        nextSlots.push("TBD");
      } else {
        nextSlots.push(homeTeam ?? awayTeam ?? null);
      }
    }
    slots = nextSlots;
  }

  if (settings.has_third_place_match && teams.length >= 4) {
    pairings.push({
      homeTeam: "TBD",
      awayTeam: "TBD",
      stage: "third_place",
      groupName: null,
      roundNumber: rounds,
      matchOrder: pairings.length + 1,
    });
  }

  return pairings;
}

export function assertTournamentSanctionApproved(sanctionStatus: string): void {
  if (sanctionStatus !== "approved") {
    throw new Error(
      "Turnamen belum mendapatkan surat keputusan (SK) pengesahan/sanction resmi dari Asosiasi.",
    );
  }
}

export function validateRefereeAssignmentPolicy(policy: RefereeAssignmentPolicy): void {
  if (policy.callerRole !== "admin" && policy.callerRole !== "organizer") {
    throw new Error("Hanya admin atau organizer yang dapat menugaskan wasit.");
  }
  if (policy.callerRole === "organizer" && policy.authority !== "delegated_organizer") {
    throw new Error(delegationError);
  }

  const today = policy.today ?? new Date().toISOString().slice(0, 10);
  if (
    policy.licenseStatus !== "verified"
    || (policy.licenseExpiryDate !== null
      && policy.licenseExpiryDate !== undefined
      && policy.licenseExpiryDate < today)
  ) {
    throw new Error("Wasit belum terakreditasi asosiasi atau lisensi telah kedaluwarsa");
  }
  if (policy.activeSanction) {
    throw new Error("Wasit sedang dalam masa sanksi Komdis dan tidak dapat ditugaskan");
  }
}

export function generatePairings(
  format: CompetitionFormat,
  inputTeams: string[],
  inputSettings: DrawSettings = {},
  random: () => number = Math.random,
): DrawPairing[] {
  const teams = shuffle(validateTeams(inputTeams), random);
  const settings = { ...defaultDrawSettings, ...inputSettings };

  if (!Number.isInteger(settings.group_count) || settings.group_count < 1) {
    throw new Error("group_count minimal bernilai 1.");
  }
  if (!Number.isInteger(settings.swiss_rounds) || settings.swiss_rounds < 1) {
    throw new Error("swiss_rounds minimal bernilai 1.");
  }
  if (!Number.isInteger(settings.advancing_per_group) || settings.advancing_per_group < 1) {
    throw new Error("advancing_per_group minimal bernilai 1.");
  }

  if (format === "single_elimination") return eliminationPairings(teams, settings);
  if (format === "half_round_robin") return roundRobinPairings(teams, "league", null, 1);
  if (format === "full_round_robin") {
    const firstLeg = roundRobinPairings(teams, "league", null, 1);
    const roundsPerLeg = teams.length % 2 === 0 ? teams.length - 1 : teams.length;
    const secondLeg = firstLeg.map((pairing, index) => ({
      ...pairing,
      homeTeam: pairing.awayTeam,
      awayTeam: pairing.homeTeam,
      roundNumber: pairing.roundNumber + roundsPerLeg,
      matchOrder: firstLeg.length + index + 1,
    }));
    return [...firstLeg, ...secondLeg];
  }
  if (format === "swiss_system") {
    return Array.from({ length: Math.floor(teams.length / 2) }, (_, index) => ({
      homeTeam: teams[index * 2] ?? null,
      awayTeam: teams[index * 2 + 1] ?? null,
      stage: "swiss_round",
      groupName: null,
      roundNumber: 1,
      matchOrder: index + 1,
    }));
  }

  const reduction = settings.group_match_reduction;
  if (reduction !== "standard" && reduction !== "cross_pot") {
    throw new Error("group_match_reduction harus bernilai standard atau cross_pot.");
  }
  const groupCount = Math.min(settings.group_count, 26, Math.floor(teams.length / 2));
  const groups = Array.from({ length: groupCount }, () => [] as string[]);
  teams.forEach((team, index) => groups[index % groupCount]?.push(team));

  return groups.flatMap((group, groupIndex) => {
    const groupName = `Group ${String.fromCharCode(65 + groupIndex)}`;
    if (reduction === "standard") {
      const pairings = roundRobinPairings(group, "group", groupName, 1);
      return pairings.map((pairing, index) => ({
        ...pairing,
        matchOrder: index + 1,
      }));
    }

    const split = Math.ceil(group.length / 2);
    const pairings: DrawPairing[] = [];
    for (let upperIndex = 0; upperIndex < split; upperIndex += 1) {
      for (let lowerIndex = split; lowerIndex < group.length; lowerIndex += 1) {
        pairings.push({
          homeTeam: group[upperIndex] ?? null,
          awayTeam: group[lowerIndex] ?? null,
          stage: "group",
          groupName,
          roundNumber: 1,
          matchOrder: pairings.length + 1,
        });
      }
    }
    return pairings;
  }).map((pairing, index) => ({ ...pairing, matchOrder: index + 1 }));
}

export async function generateTournamentDraw(
  tournamentId: string,
  categoryId: string,
  format: CompetitionFormat,
  settings: DrawSettings = {},
): Promise<string> {
  const { data, error } = await supabase.rpc("generate_tournament_draw", {
    p_tournament_id: tournamentId,
    p_category_id: categoryId,
    p_format: format,
    p_settings: settings as Json,
  });
  if (error) throw error;
  if (!data) throw new Error("RPC tidak mengembalikan ID drawing.");
  return data;
}

export async function resetTournamentDraw(drawId: string): Promise<void> {
  const { error } = await supabase.rpc("reset_tournament_draw", { p_draw_id: drawId });
  if (error) throw error;
}

export function validateDrawSubmission(
  sanctionStatus: string,
  approvedTeamCount: number,
  format: CompetitionFormat,
  settings: DrawSettings,
): void {
  assertTournamentSanctionApproved(sanctionStatus);
  if (!Number.isInteger(approvedTeamCount) || approvedTeamCount < 2) {
    throw new Error("Drawing memerlukan minimal dua tim dengan pendaftaran disetujui.");
  }
  if (
    format === "group_knockout"
    && settings.group_match_reduction !== undefined
    && settings.group_match_reduction !== "standard"
    && settings.group_match_reduction !== "cross_pot"
  ) {
    throw new Error("Opsi pengurangan laga grup tidak valid.");
  }
}

export async function fetchTournamentDrawDetails(
  tournamentId: string,
  categoryId: string,
): Promise<TournamentDrawDetails> {
  const [drawResult, matchResult] = await Promise.all([
    supabase
      .from("tournament_draws")
      .select("id, format, total_teams, settings, status, drawn_at")
      .eq("tournament_id", tournamentId)
      .eq("category_id", categoryId)
      .maybeSingle(),
    supabase
      .from("matches")
      .select("id, home_team, away_team, stage, group_name, round_number, match_order, status, kickoff_at")
      .eq("tournament_id", tournamentId)
      .eq("category_id", categoryId)
      .order("match_order", { ascending: true }),
  ]);
  if (drawResult.error) throw drawResult.error;
  if (matchResult.error) throw matchResult.error;
  return { draw: drawResult.data, matches: matchResult.data ?? [] };
}
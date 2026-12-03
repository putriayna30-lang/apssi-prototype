import { beforeEach, describe, expect, it, vi } from "vitest";

const supabaseMock = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({ supabase: supabaseMock }));

import {
  assertTournamentSanctionApproved,
  generatePairings,
  generateTournamentDraw,
  resetTournamentDraw,
  validateRefereeAssignmentPolicy,
} from "../src/lib/tournament-draw";
import { assignMatchReferee, getRefereeRpcErrorMessage } from "../src/lib/referee";

const teams = ["SSB A", "SSB B", "SSB C", "SSB D", "SSB E", "SSB F", "SSB G", "SSB H"];
const stableRandom = () => 0.5;

describe("tournament drawing rules", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects drawing before association sanction approval", () => {
    expect(() => assertTournamentSanctionApproved("submitted")).toThrow(
      "Turnamen belum mendapatkan surat keputusan (SK) pengesahan/sanction resmi dari Asosiasi.",
    );
    expect(() => assertTournamentSanctionApproved("approved")).not.toThrow();
  });

  it("generates knockout pairings and advances bye teams into later rounds", () => {
    const pairings = generatePairings("single_elimination", teams.slice(0, 5), {}, stableRandom);
    expect(pairings.filter((pairing) => pairing.roundNumber === 1)).toHaveLength(2);
    expect(pairings.map((pairing) => pairing.stage)).toContain("final");
    expect(pairings.at(-1)).toMatchObject({ stage: "third_place", homeTeam: "TBD", awayTeam: "TBD" });
  });

  it("generates one- and two-leg round robin schedules", () => {
    expect(generatePairings("half_round_robin", teams.slice(0, 4), {}, stableRandom)).toHaveLength(6);
    const full = generatePairings("full_round_robin", teams.slice(0, 4), {}, stableRandom);
    expect(full).toHaveLength(12);
    expect(full.slice(6).every((pairing) => pairing.roundNumber > 3)).toBe(true);
    expect(full.slice(6).every((pairing, index) =>
      pairing.homeTeam === full[index].awayTeam && pairing.awayTeam === full[index].homeTeam,
    )).toBe(true);
  });

  it("generates the first Swiss round, leaving an odd team on a bye", () => {
    const pairings = generatePairings("swiss_system", teams.slice(0, 5), {}, stableRandom);
    expect(pairings).toHaveLength(2);
    expect(pairings.every((pairing) => pairing.stage === "swiss_round" && pairing.roundNumber === 1)).toBe(true);
  });

  it("generates group schedules for both standard and reduced cross-pot modes", () => {
    const standard = generatePairings("group_knockout", teams, {
      group_count: 2,
      group_match_reduction: "standard",
    }, stableRandom);
    const crossPot = generatePairings("group_knockout", teams, {
      group_count: 2,
      group_match_reduction: "cross_pot",
    }, stableRandom);

    expect(standard).toHaveLength(12);
    expect(crossPot).toHaveLength(8);
    expect(new Set(crossPot.map((pairing) => pairing.groupName)).size).toBe(2);
  });

  it("calls generation and reset RPCs with the expected arguments", async () => {
    supabaseMock.rpc.mockResolvedValueOnce({ data: "draw-1", error: null });
    await expect(generateTournamentDraw("tournament-1", "category-1", "swiss_system", {
      swiss_rounds: 5,
    })).resolves.toBe("draw-1");
    expect(supabaseMock.rpc).toHaveBeenCalledWith("generate_tournament_draw", {
      p_tournament_id: "tournament-1",
      p_category_id: "category-1",
      p_format: "swiss_system",
      p_settings: { swiss_rounds: 5 },
    });

    supabaseMock.rpc.mockResolvedValueOnce({ data: null, error: null });
    await expect(resetTournamentDraw("draw-1")).resolves.toBeUndefined();
    expect(supabaseMock.rpc).toHaveBeenLastCalledWith("reset_tournament_draw", {
      p_draw_id: "draw-1",
    });
  });
});

describe("referee assignment delegation and eligibility", () => {
  beforeEach(() => vi.clearAllMocks());

  const eligible = {
    licenseStatus: "verified",
    licenseExpiryDate: "2027-01-01",
    activeSanction: false,
    today: "2026-12-03",
  };

  it("rejects organizer assignment when authority remains with the association", () => {
    expect(() => validateRefereeAssignmentPolicy({
      ...eligible,
      callerRole: "organizer",
      authority: "association",
    })).toThrow("wewenang eksklusif Asosiasi");
  });

  it("allows organizer assignment when delegation is enabled", () => {
    expect(() => validateRefereeAssignmentPolicy({
      ...eligible,
      callerRole: "organizer",
      authority: "delegated_organizer",
    })).not.toThrow();
  });

  it("allows association admins regardless of tournament delegation", () => {
    expect(() => validateRefereeAssignmentPolicy({
      ...eligible,
      callerRole: "admin",
      authority: "association",
    })).not.toThrow();
  });

  it("rejects unverified, expired, or actively sanctioned referees", () => {
    expect(() => validateRefereeAssignmentPolicy({
      ...eligible,
      callerRole: "admin",
      authority: "association",
      licenseStatus: "pending",
    })).toThrow("belum terakreditasi");
    expect(() => validateRefereeAssignmentPolicy({
      ...eligible,
      callerRole: "admin",
      authority: "association",
      licenseExpiryDate: "2026-12-02",
    })).toThrow("lisensi telah kedaluwarsa");
    expect(() => validateRefereeAssignmentPolicy({
      ...eligible,
      callerRole: "admin",
      authority: "association",
      activeSanction: true,
    })).toThrow("sanksi Komdis");
  });

  it("surfaces the association delegation denial descriptively from the assignment RPC", async () => {
    const error = { message: "Penugasan wasit adalah wewenang eksklusif Asosiasi (PSSI). Turnamen ini tidak memiliki izin delegasi penugasan wasit." };
    supabaseMock.rpc.mockResolvedValue({ error });

    await expect(assignMatchReferee("match-1", "referee-1")).rejects.toThrow(error.message);
    expect(getRefereeRpcErrorMessage(error)).toBe(error.message);
  });
});
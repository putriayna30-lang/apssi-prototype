import { beforeEach, describe, expect, it, vi } from "vitest";

const supabaseMock = vi.hoisted(() => ({
  auth: { getUser: vi.fn() },
  rpc: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: supabaseMock }));

import {
  approveTournamentSanction,
  updateTournamentRefereeDelegation,
} from "../src/lib/association";
import {
  validateDrawSubmission,
  generateTournamentDraw,
} from "../src/lib/tournament-draw";

describe("association referee delegation RPCs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    supabaseMock.auth.getUser.mockResolvedValue({ data: { user: { id: "admin-1" } }, error: null });
    supabaseMock.rpc.mockResolvedValue({ data: true, error: null });
  });

  it("passes the referee authority when approving a tournament sanction", async () => {
    await approveTournamentSanction(
      "tournament-1",
      "SK-PSSI-2026-001",
      "delegated_organizer",
    );

    expect(supabaseMock.rpc).toHaveBeenLastCalledWith("review_tournament_sanction", {
      p_tournament_id: "tournament-1",
      p_status: "approved",
      p_sanction_number: "SK-PSSI-2026-001",
      p_referee_assignment_authority: "delegated_organizer",
    });
  });

  it("updates referee delegation through the admin-only RPC", async () => {
    await updateTournamentRefereeDelegation("tournament-1", "association");
    expect(supabaseMock.rpc).toHaveBeenLastCalledWith("update_tournament_referee_delegation", {
      p_tournament_id: "tournament-1",
      p_authority: "association",
    });
  });
});

describe("drawing form validation", () => {
  it("rejects an unapproved tournament and fewer than two approved teams", () => {
    expect(() => validateDrawSubmission("submitted", 4, "single_elimination", {})).toThrow(
      "belum mendapatkan surat keputusan",
    );
    expect(() => validateDrawSubmission("approved", 1, "single_elimination", {})).toThrow(
      "minimal dua tim",
    );
  });

  it("sends cross-pot reduction in the group knockout RPC settings", async () => {
    supabaseMock.rpc.mockResolvedValue({ data: "draw-1", error: null });
    await generateTournamentDraw("tournament-1", "category-1", "group_knockout", {
      group_count: 2,
      group_match_reduction: "cross_pot",
    });

    expect(supabaseMock.rpc).toHaveBeenCalledWith("generate_tournament_draw", {
      p_tournament_id: "tournament-1",
      p_category_id: "category-1",
      p_format: "group_knockout",
      p_settings: { group_count: 2, group_match_reduction: "cross_pot" },
    });
  });
});
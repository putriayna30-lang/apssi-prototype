import { beforeEach, describe, expect, it, vi } from "vitest";

const supabaseMock = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({ supabase: supabaseMock }));

import {
  assignMatchReferee,
  confirmMatchAssignment,
  submitMatchRefereeReport,
} from "../src/lib/referee";

describe("referee assignment and match reports", () => {
  beforeEach(() => vi.clearAllMocks());

  it("assigns a referee with a verified, current license through the RPC", async () => {
    supabaseMock.rpc.mockResolvedValue({ error: null });

    await expect(assignMatchReferee("match-1", "referee-1")).resolves.toBeUndefined();
    expect(supabaseMock.rpc).toHaveBeenCalledWith("assign_match_referee", {
      p_match_id: "match-1",
      p_referee_user_id: "referee-1",
    });
  });

  it("propagates the RPC rejection when the referee has no verified license", async () => {
    const error = new Error("Wasit belum terakreditasi asosiasi atau lisensi telah kedaluwarsa");
    supabaseMock.rpc.mockResolvedValue({ error });

    await expect(assignMatchReferee("match-1", "referee-unverified")).rejects.toBe(error);
  });

  it("propagates the RPC rejection when the referee has an active disciplinary sanction", async () => {
    const error = new Error("Wasit sedang dalam masa sanksi Komdis dan tidak dapat ditugaskan");
    supabaseMock.rpc.mockResolvedValue({ error });

    await expect(assignMatchReferee("match-1", "referee-sanctioned")).rejects.toBe(error);
  });

  it("confirms a referee assignment through the RPC", async () => {
    supabaseMock.rpc.mockResolvedValue({ error: null });

    await expect(confirmMatchAssignment("match-1")).resolves.toBeUndefined();
    expect(supabaseMock.rpc).toHaveBeenCalledWith("confirm_match_assignment", {
      p_match_id: "match-1",
    });
  });

  it("submits referee notes and an incident report through the RPC", async () => {
    supabaseMock.rpc.mockResolvedValue({ error: null });

    await expect(
      submitMatchRefereeReport("match-1", "  Catatan wasit  ", "  Insiden  "),
    ).resolves.toBeUndefined();
    expect(supabaseMock.rpc).toHaveBeenCalledWith("submit_match_referee_report", {
      p_match_id: "match-1",
      p_referee_notes: "  Catatan wasit  ",
      p_incident_report: "  Insiden  ",
    });
  });
});
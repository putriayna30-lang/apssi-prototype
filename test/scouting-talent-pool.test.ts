import { readFile } from "node:fs/promises";
import { beforeEach, describe, expect, it, vi } from "vitest";

const supabaseMock = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: supabaseMock }));

import {
  extractInitials,
  getScoutingTalentPool,
  maskFootballId,
  requestScoutContact,
  respondScoutContact,
  toggleScoutWatchlist,
} from "../src/lib/scout";

describe("scouting talent pool privacy", () => {
  beforeEach(() => vi.clearAllMocks());

  it("masks a Football ID while retaining only year and final digits", () => {
    expect(maskFootballId("IDN-FB-2014-123418")).toBe("IDN-FB-2014-••••18");
    expect(maskFootballId("invalid-1234")).toBe("••••34");
    expect(maskFootballId("42")).toBe("••••");
    expect(maskFootballId(" ")).toBe("");
  });

  it("extracts initials from the first and last name", () => {
    expect(extractInitials("Rizky Pratama")).toBe("RP");
    expect(extractInitials("  Siti  ")).toBe("S");
    expect(extractInitials(" ")).toBe("");
  });

  it("requires explicit guardian scouting consent in the database pool query", async () => {
    const migration = await readFile(
      "supabase/migrations/20261203125359_phase4_scouting_talent_pool.sql",
      "utf8",
    );
    expect(migration).toMatch(
      /AND EXISTS\s*\(\s*SELECT 1 FROM public\.player_consents AS pc\s*WHERE pc\.player_id = p\.id\s*AND pc\.scouting_allowed = true\s*\)/,
    );
    expect(migration).toMatch(
      /AND NOT EXISTS\s*\(\s*SELECT 1 FROM public\.disciplinary_sanctions AS sanction/,
    );

    const consentingPlayer = { player_id: "player-consenting", masked_football_id: "IDN-FB-2014-••••18" };
    supabaseMock.rpc.mockResolvedValue({ data: [consentingPlayer], error: null });

    await expect(getScoutingTalentPool()).resolves.toEqual([consentingPlayer]);
    expect(supabaseMock.rpc).toHaveBeenCalledWith("get_scouting_talent_pool", {
      p_age_group: null,
      p_position: null,
      p_dominant_foot: null,
      p_min_matches: 0,
    });
  });

  it("uses the toggle RPC result for add and remove states", async () => {
    supabaseMock.rpc
      .mockResolvedValueOnce({ data: true, error: null })
      .mockResolvedValueOnce({ data: false, error: null });

    await expect(toggleScoutWatchlist("player-1", "high", "Pantau turnamen berikutnya")).resolves.toBe(true);
    await expect(toggleScoutWatchlist("player-1")).resolves.toBe(false);

    expect(supabaseMock.rpc).toHaveBeenNthCalledWith(1, "toggle_scout_watchlist", {
      p_player_id: "player-1",
      p_priority: "high",
      p_notes: "Pantau turnamen berikutnya",
    });
    expect(supabaseMock.rpc).toHaveBeenNthCalledWith(2, "toggle_scout_watchlist", {
      p_player_id: "player-1",
      p_priority: "medium",
      p_notes: "",
    });
  });

  it("creates a contact request and submits a parent decision", async () => {
    supabaseMock.rpc
      .mockResolvedValueOnce({ data: "request-1", error: null })
      .mockResolvedValueOnce({ data: null, error: null });

    await expect(requestScoutContact("player-1", "Undangan Trial", "Mohon hubungi wali.")).resolves.toBe("request-1");
    await expect(respondScoutContact("request-1", "approved", "Silakan hubungi saya.")).resolves.toBeUndefined();

    expect(supabaseMock.rpc).toHaveBeenNthCalledWith(1, "request_scout_contact", {
      p_player_id: "player-1",
      p_purpose: "Undangan Trial",
      p_message: "Mohon hubungi wali.",
    });
    expect(supabaseMock.rpc).toHaveBeenNthCalledWith(2, "respond_scout_contact", {
      p_request_id: "request-1",
      p_status: "approved",
      p_note: "Silakan hubungi saya.",
    });
  });
});

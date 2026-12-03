import { beforeEach, describe, expect, it, vi } from "vitest";

const supabaseMock = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: supabaseMock }));

import {
  getScoutingTalentPool,
  requestScoutContact,
  toPublicScoutTalent,
  toggleScoutWatchlist,
  toScoutingTalentPoolRpcArgs,
} from "../src/lib/scout";

describe("scouting UI data contracts", () => {
  beforeEach(() => vi.clearAllMocks());

  it("maps search filters to the talent-pool RPC arguments", async () => {
    const filters = {
      ageGroup: "U14",
      position: "CM",
      dominantFoot: "left",
      minMatches: 5,
    };
    supabaseMock.rpc.mockResolvedValue({ data: [], error: null });

    expect(toScoutingTalentPoolRpcArgs(filters)).toEqual({
      p_age_group: "U14",
      p_position: "CM",
      p_dominant_foot: "left",
      p_min_matches: 5,
    });
    await getScoutingTalentPool(filters);
    expect(supabaseMock.rpc).toHaveBeenCalledWith(
      "get_scouting_talent_pool",
      toScoutingTalentPoolRpcArgs(filters),
    );
  });

  it("routes watchlist toggles and trial contact requests through their RPCs", async () => {
    supabaseMock.rpc
      .mockResolvedValueOnce({ data: true, error: null })
      .mockResolvedValueOnce({ data: "request-1", error: null });

    await expect(toggleScoutWatchlist("player-1", "high", "Pantau laga resmi")).resolves.toBe(true);
    await expect(
      requestScoutContact("player-1", "Undangan Trial", "Mohon sampaikan undangan ini kepada wali."),
    ).resolves.toBe("request-1");

    expect(supabaseMock.rpc).toHaveBeenNthCalledWith(1, "toggle_scout_watchlist", {
      p_player_id: "player-1",
      p_priority: "high",
      p_notes: "Pantau laga resmi",
    });
    expect(supabaseMock.rpc).toHaveBeenNthCalledWith(2, "request_scout_contact", {
      p_player_id: "player-1",
      p_purpose: "Undangan Trial",
      p_message: "Mohon sampaikan undangan ini kepada wali.",
    });
  });

  it("projects only masked and consent-safe talent fields to scout UI state", () => {
    const talent = {
      player_id: "player-1",
      masked_football_id: "IDN-FB-2014-••••18",
      initials: "RP",
      birth_year: 2014,
      age: 12,
      category: "U12",
      position: "CM",
      dominant_foot: "right",
      region: "Kota Makassar",
      club_name: "Klub Contoh",
      official_matches_count: 12,
      goals_count: 3,
      yellow_cards_count: 1,
      red_cards_count: 0,
      development_score: 8.2,
      trend: "+0.4",
      is_in_watchlist: false,
      contact_request_status: null,
      full_name: "Nama Lengkap Anak",
      guardian_phone: "+6281234567890",
    } as Parameters<typeof toPublicScoutTalent>[0] & {
      full_name: string;
      guardian_phone: string;
    };

    const publicTalent = toPublicScoutTalent(talent);

    expect(publicTalent.masked_football_id).toBe("IDN-FB-2014-••••18");
    expect(publicTalent.initials).toBe("RP");
    expect(publicTalent).not.toHaveProperty("full_name");
    expect(publicTalent).not.toHaveProperty("guardian_phone");
  });
});
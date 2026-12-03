import { readFile } from "node:fs/promises";
import { beforeEach, describe, expect, it, vi } from "vitest";

const supabaseMock = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: supabaseMock }));

import {
  getParentScoutContactRequests,
  respondScoutContact,
  updateParentScoutingConsent,
} from "../src/lib/scout";

describe("parent scouting approval helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    supabaseMock.from.mockReturnValue({
      upsert: vi.fn().mockResolvedValue({ error: null }),
    });
  });

  it("loads requests through the parent-scoped RPC", async () => {
    const request = {
      request_id: "request-1",
      status: "pending",
      scout_name: "Scout Terverifikasi",
    };
    supabaseMock.rpc.mockResolvedValue({ data: [request], error: null });

    await expect(getParentScoutContactRequests("player-1")).resolves.toEqual([request]);
    expect(supabaseMock.rpc).toHaveBeenCalledWith("get_parent_scout_contact_requests", {
      p_player_id: "player-1",
    });
  });

  it.each(["approved", "rejected"] as const)("submits a %s decision through the existing RPC", async (status) => {
    supabaseMock.rpc.mockResolvedValue({ data: null, error: null });

    await expect(respondScoutContact("request-1", status, "Terima kasih.")).resolves.toBeUndefined();
    expect(supabaseMock.rpc).toHaveBeenCalledWith("respond_scout_contact", {
      p_request_id: "request-1",
      p_status: status,
      p_note: "Terima kasih.",
    });
  });

  it("updates only the child's scouting consent through the linked-parent table policy", async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null });
    supabaseMock.from.mockReturnValue({ upsert });

    await expect(updateParentScoutingConsent("player-1", "parent-1", true)).resolves.toBeUndefined();

    expect(supabaseMock.from).toHaveBeenCalledWith("player_consents");
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        player_id: "player-1",
        parent_id: "parent-1",
        scouting_allowed: true,
      }),
      { onConflict: "player_id" },
    );
    expect(Object.keys(upsert.mock.calls[0]![0])).toEqual([
      "player_id",
      "parent_id",
      "scouting_allowed",
      "updated_at",
    ]);
  });

  it("keeps request updates RPC-only and releases guardian email only for approved verified scouts", async () => {
    const migration = await readFile(
      "supabase/migrations/20261203135126_parent_scout_contact_approval.sql",
      "utf8",
    );

    expect(migration).toMatch(/REVOKE UPDATE \(status, response_note, responded_at\)/);
    expect(migration).toMatch(/GRANT SELECT \(id, scout_user_id, player_id, purpose, message, status, created_at, responded_at, guardian_contact_email\)/);
    expect(migration).toMatch(/WHERE scr\.player_id = p_player_id\s+AND \(SELECT auth\.uid\(\)\) IS NOT NULL/);
    expect(migration).toMatch(/pl\.user_id = \(SELECT auth\.uid\(\)\)\s+AND pl\.relation = 'parent'/);
    expect(migration).toMatch(/guardian_contact_email = CASE WHEN p_status = 'approved' THEN v_guardian_email ELSE NULL END/);
    expect(migration).toMatch(/sp\.verification_status = 'verified'/);
    expect(migration).toMatch(/pl\.user_id = v_user_id\s+AND pl\.relation = 'parent'/);
    expect(migration).toMatch(/scout_contact_requests_guardian_contact_approved_check/);
  });
});
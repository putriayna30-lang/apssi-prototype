import { beforeEach, describe, expect, it, vi } from "vitest";
import { getApssiChapterScope, getApssiKtaReviewActions } from "@/lib/apssi-governance";

const supabaseMocks = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  user: null as null | { id: string; user_metadata?: Record<string, unknown> },
}));

vi.mock("@/integrations/supabase/discipline.types", () => ({
  disciplineSupabase: {
    from: supabaseMocks.from,
    rpc: supabaseMocks.rpc,
    auth: {
      getUser: vi.fn(async () => ({ data: { user: supabaseMocks.user }, error: null })),
    },
  },
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { storage: { from: vi.fn() } },
}));

import { resolveSmartRedirect } from "@/lib/auth-redirect";
import { reviewCoachKtaTiered } from "@/lib/apssi";

const chapters = [
  { id: "dpp", parent_id: null },
  { id: "dpd", parent_id: "dpp" },
  { id: "gowa", parent_id: "dpd" },
  { id: "makassar", parent_id: "dpd" },
  { id: "gowa-korwil", parent_id: "gowa" },
];

beforeEach(() => {
  supabaseMocks.user = null;
  supabaseMocks.rpc.mockReset();
  supabaseMocks.from.mockImplementation((table: string) => {
    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      lte: vi.fn(),
      gte: vi.fn(),
      in: vi.fn(),
      limit: vi.fn(),
      maybeSingle: vi.fn(),
    };
    for (const method of [query.select, query.eq, query.lte, query.gte, query.in, query.limit]) {
      method.mockReturnValue(query);
    }
    query.maybeSingle.mockImplementation(async () => ({
      data: table === "apssi_officials" ? { id: "official-1" } : null,
      error: null,
    }));
    return query;
  });
});

describe("APSSI tiered governance", () => {
  it("lets a provincial DPD manage its DPCs but isolates sibling DPCs", () => {
    const dpdContext = { chapter_id: "dpd", chapter_level: "provinsi", is_admin: false };
    const gowaContext = { chapter_id: "gowa", chapter_level: "kab_kota", is_admin: false };

    expect(getApssiChapterScope(chapters, dpdContext)).toContain("makassar");
    expect(getApssiChapterScope(chapters, gowaContext)).toContain("gowa-korwil");
    expect(getApssiChapterScope(chapters, gowaContext)).not.toContain("makassar");
  });

  it("exposes DPC recommendation then DPD approval actions by KTA status", () => {
    const dpc = { chapter_id: "gowa", chapter_level: "kab_kota", is_admin: false };
    const dpd = { chapter_id: "dpd", chapter_level: "provinsi", is_admin: false };

    expect(getApssiKtaReviewActions("pending", dpc)).toEqual([
      { stage: "dpc", decision: "recommend" },
      { stage: "dpc", decision: "reject" },
    ]);
    expect(getApssiKtaReviewActions("pending_dpc", dpc)).toEqual([
      { stage: "dpc", decision: "recommend" },
      { stage: "dpc", decision: "reject" },
    ]);
    expect(getApssiKtaReviewActions("verified_dpc", dpd)).toEqual([
      { stage: "dpd", decision: "approve" },
      { stage: "dpd", decision: "reject" },
    ]);
    expect(getApssiKtaReviewActions("verified_dpc", dpc)).toEqual([]);
  });

  it("submits the DPC recommendation before the DPD approval and accepts the issued KTA", async () => {
    supabaseMocks.rpc
      .mockResolvedValueOnce({ data: { registration_status: "verified_dpc" }, error: null })
      .mockResolvedValueOnce({
        data: { registration_status: "registered", kta_number: "73.01.0001" },
        error: null,
      });

    const recommended = await reviewCoachKtaTiered(
      "profile-1",
      "dpc",
      "recommend",
      "Dokumen sesuai",
    );
    const approved = await reviewCoachKtaTiered("profile-1", "dpd", "approve");

    expect(recommended).toMatchObject({ registration_status: "verified_dpc" });
    expect(approved).toMatchObject({ registration_status: "registered", kta_number: "73.01.0001" });
    expect(supabaseMocks.rpc.mock.calls.map((call) => call[1])).toEqual([
      {
        _profile_id: "profile-1",
        _action: "verify_dpc",
        _rejection_reason: null,
        _notes: "Dokumen sesuai",
      },
      {
        _profile_id: "profile-1",
        _action: "approve_dpd",
        _rejection_reason: null,
        _notes: null,
      },
    ]);
  });

  it("redirects an active APSSI official to the APSSI portal", async () => {
    supabaseMocks.user = { id: "officer-1" };
    supabaseMocks.from.mockClear();
    await expect(resolveSmartRedirect("officer-1")).resolves.toBe("/apssi");
    expect(supabaseMocks.from).toHaveBeenNthCalledWith(1, "profiles");
    expect(supabaseMocks.from).toHaveBeenNthCalledWith(2, "apssi_officials");
  });
});

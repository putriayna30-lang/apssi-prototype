import { beforeEach, describe, expect, it, vi } from "vitest";

const clientMock = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  storage: {
    from: vi.fn(),
  },
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: clientMock }));
vi.mock("@/integrations/supabase/discipline.types", () => ({ disciplineSupabase: clientMock }));

import {
  assignMatchReferee,
  fetchDelegatedMatches,
  fetchEligibleReferees,
} from "../src/lib/association";
import {
  buildSanctionInput,
  revokeDisciplinarySanction,
  type SanctionTargetType,
} from "../src/lib/discipline";
import {
  getLetterSignedUrl,
  uploadOfficialSkDocument,
} from "../src/lib/apssi-letters";

describe("association referee assignment and Komdis phase 2", () => {
  beforeEach(() => vi.clearAllMocks());

  it("accepts verified, sanction-free referees through the assignment RPC", async () => {
    clientMock.rpc.mockResolvedValue({ data: null, error: null });
    await expect(assignMatchReferee("match-1", "referee-clean")).resolves.toBeUndefined();
    expect(clientMock.rpc).toHaveBeenCalledWith("assign_match_referee", {
      p_match_id: "match-1",
      p_referee_user_id: "referee-clean",
    });
  });

  it("rejects a sanctioned referee by propagating the RPC rejection", async () => {
    const error = new Error("Wasit sedang dalam masa sanksi Komdis dan tidak dapat ditugaskan");
    clientMock.rpc.mockResolvedValue({ data: null, error });
    await expect(assignMatchReferee("match-1", "referee-sanctioned")).rejects.toBe(error);
  });

  it("loads delegated matches and eligible referees through their RPCs", async () => {
    clientMock.rpc
      .mockResolvedValueOnce({ data: [{ match_id: "match-1" }], error: null })
      .mockResolvedValueOnce({ data: [{ referee_user_id: "referee-1" }], error: null });

    await expect(fetchDelegatedMatches("tournament-1")).resolves.toEqual([{ match_id: "match-1" }]);
    await expect(fetchEligibleReferees()).resolves.toEqual([{ referee_user_id: "referee-1" }]);
    expect(clientMock.rpc).toHaveBeenNthCalledWith(1, "get_association_delegated_matches", {
      p_tournament_id: "tournament-1",
    });
    expect(clientMock.rpc).toHaveBeenNthCalledWith(2, "get_eligible_referees_for_assignment");
  });

  it("parses and validates sanction target types for referee, coach, and club", () => {
    const targets: SanctionTargetType[] = ["referee", "coach", "club"];

    for (const targetType of targets) {
      expect(buildSanctionInput({
        targetType,
        targetId: `${targetType}-1`,
        targetName: `${targetType} name`,
        violationCategory: "indisipliner_lainnya",
        sanctionType: "skorsing_sementara",
        skDecisionNumber: `SK-${targetType}-1`,
        reason: "Pelanggaran telah ditinjau.",
        endDate: "2027-01-31",
      }, "association_komdis")).toMatchObject({
        targetType,
        issuerOrg: "association_komdis",
      });
    }
  });

  it("revokes a sanction through the dedicated RPC", async () => {
    clientMock.rpc.mockResolvedValue({ data: null, error: null });
    await expect(revokeDisciplinarySanction("sanction-1", "Putusan dibatalkan resmi")).resolves.toBeUndefined();
    expect(clientMock.rpc).toHaveBeenCalledWith("revoke_disciplinary_sanction", {
      p_sanction_id: "sanction-1",
      p_revoke_reason: "Putusan dibatalkan resmi",
    });
  });

  it("builds the official SK storage path and returns a 300-second signed URL", async () => {
    clientMock.storage.from.mockReturnValue({
      upload: vi.fn().mockResolvedValue({ error: null }),
      createSignedUrl: vi.fn().mockResolvedValue({
        data: { signedUrl: "https://signed.example/document.pdf" },
        error: null,
      }),
    });

    const file = new File(["pdf"], "SK Pengurus 2026.pdf", { type: "application/pdf" });
    const path = await uploadOfficialSkDocument("chapter-73", file);

    expect(path).toMatch(/^chapter-73\/officials\/\d+_SK_Pengurus_2026\.pdf$/);
    expect(await getLetterSignedUrl(path)).toBe("https://signed.example/document.pdf");
  });
});

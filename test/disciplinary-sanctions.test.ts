import { beforeEach, describe, expect, it, vi } from "vitest";

const supabaseMock = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({ supabase: supabaseMock }));

import { southSulawesiApssiChapters } from "../src/lib/apssi";
import {
  canRestoreSanctionedEntity,
  checkEntityBan,
  issueSanction,
  isBlockingSanction,
  isDisciplinarySanctionActive,
  revokeSanction,
} from "../src/lib/discipline";

describe("APSSI Sulawesi Selatan hierarchy seed", () => {
  it("contains the provincial chapter and all 24 city/regency chapters", () => {
    const province = southSulawesiApssiChapters.filter((chapter) => chapter.level === "provinsi");
    const districts = southSulawesiApssiChapters.filter((chapter) => chapter.level === "kab_kota");

    expect(province).toHaveLength(1);
    expect(province[0]).toMatchObject({
      code: "APSSI-PROV-73",
      name: "APSSI Provinsi Sulawesi Selatan",
      parentCode: null,
    });
    expect(districts).toHaveLength(24);
    expect(districts.every((chapter) => chapter.parentCode === "APSSI-PROV-73")).toBe(true);
    expect(new Set(southSulawesiApssiChapters.map((chapter) => chapter.code)).size).toBe(25);
    expect(districts.map((chapter) => chapter.code).sort()).toEqual([
      "APSSI-KAB-7301", "APSSI-KAB-7302", "APSSI-KAB-7303", "APSSI-KAB-7304",
      "APSSI-KAB-7305", "APSSI-KAB-7306", "APSSI-KAB-7307", "APSSI-KAB-7308",
      "APSSI-KAB-7309", "APSSI-KAB-7310", "APSSI-KAB-7311", "APSSI-KAB-7312",
      "APSSI-KAB-7313", "APSSI-KAB-7314", "APSSI-KAB-7315", "APSSI-KAB-7316",
      "APSSI-KAB-7317", "APSSI-KAB-7318", "APSSI-KAB-7322", "APSSI-KAB-7324",
      "APSSI-KAB-7326", "APSSI-KAB-7371", "APSSI-KAB-7372", "APSSI-KAB-7373",
    ]);
  });
});

describe("disciplinary sanction enforcement", () => {
  const today = "2026-11-30";

  beforeEach(() => vi.clearAllMocks());

  it("blocks tournament registration for an active age-theft club ban", () => {
    expect(isBlockingSanction({
      status: "active",
      sanction_type: "teguran",
      end_date: null,
      target_type: "club",
      violation_category: "pencurian_umur",
    }, today)).toBe(true);
  });

  it("blocks a coach lineup while an active temporary suspension applies", () => {
    expect(isBlockingSanction({
      status: "active",
      sanction_type: "skorsing_sementara",
      end_date: "2026-12-15",
    }, today)).toBe(true);
  });

  it("does not block a revoked or expired sanction", () => {
    expect(isDisciplinarySanctionActive({ status: "revoked", end_date: null }, today)).toBe(false);
    expect(isBlockingSanction({
      status: "active",
      sanction_type: "banned_permanen",
      end_date: "2026-11-29",
    }, today)).toBe(false);
  });

  it("keeps a coach restricted until every other active sanction is gone", () => {
    expect(canRestoreSanctionedEntity([
      { status: "active", end_date: null },
    ], today)).toBe(false);
    expect(canRestoreSanctionedEntity([
      { status: "revoked", end_date: null },
      { status: "active", end_date: "2026-11-29" },
    ], today)).toBe(true);
  });

  it("calls the admin issue RPC with target, decision number and reason", async () => {
    supabaseMock.rpc.mockResolvedValue({ data: "sanction-1", error: null });
    const sanctionId = await issueSanction({
      targetType: "club",
      targetId: "club-1",
      targetName: "SSB Garuda",
      issuerOrg: "apssi_provinsi",
      violationCategory: "pencurian_umur",
      sanctionType: "banned_permanen",
      skDecisionNumber: "SK-APSSI/2026/001",
      reason: "Pemalsuan tahun lahir pemain.",
    });

    expect(sanctionId).toBe("sanction-1");
    expect(supabaseMock.rpc).toHaveBeenCalledWith("issue_disciplinary_sanction", expect.objectContaining({
      p_target_type: "club",
      p_target_id: "club-1",
      p_sanction_type: "banned_permanen",
      p_sk_decision_number: "SK-APSSI/2026/001",
    }));
  });

  it("reads the active ban details from the security-definer RPC", async () => {
    const banStatus = {
      is_banned: true,
      sanction_type: "banned_permanen",
      sk_decision_number: "SK-APSSI/2026/001",
      violation_category: "pencurian_umur",
      end_date: null,
    };
    supabaseMock.rpc.mockResolvedValue({ data: [banStatus], error: null });

    await expect(checkEntityBan("club", "club-1")).resolves.toEqual(banStatus);
    expect(supabaseMock.rpc).toHaveBeenCalledWith("check_entity_ban_status", {
      p_target_type: "club",
      p_target_id: "club-1",
    });
  });

  it("checks a coach ban by the authenticated coach entity ID", async () => {
    supabaseMock.rpc.mockResolvedValue({
      data: [{
        is_banned: true,
        sanction_type: "banned_permanen",
        sk_decision_number: "SK-APSSI/2026/002",
        violation_category: "pelanggaran_lisensi",
        end_date: null,
      }],
      error: null,
    });

    const status = await checkEntityBan("coach", "coach-user-1");
    expect(status.is_banned).toBe(true);
    expect(status.sk_decision_number).toBe("SK-APSSI/2026/002");
    expect(supabaseMock.rpc).toHaveBeenCalledWith("check_entity_ban_status", {
      p_target_type: "coach",
      p_target_id: "coach-user-1",
    });
  });

  it("revokes a sanction through the admin RPC with a required reason", async () => {
    supabaseMock.rpc.mockResolvedValue({ data: null, error: null });
    await revokeSanction("sanction-1", "Keputusan dicabut setelah banding.");
    expect(supabaseMock.rpc).toHaveBeenCalledWith("revoke_disciplinary_sanction", {
      p_sanction_id: "sanction-1",
      p_revoke_reason: "Keputusan dicabut setelah banding.",
    });
    await expect(revokeSanction("sanction-1", "  ")).rejects.toThrow("Alasan pencabutan");
  });
});
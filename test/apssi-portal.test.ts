import { describe, expect, it, vi } from "vitest";

const supabaseMock = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: supabaseMock }));

import {
  filterApssiChapters,
  filterCoachApssiProfiles,
  southSulawesiApssiChapters,
  type CoachApssiProfile,
} from "../src/lib/apssi";
import { buildSanctionInput, issueSanction } from "../src/lib/discipline";

const profiles: CoachApssiProfile[] = [
  {
    id: "profile-1",
    coach_user_id: "coach-1",
    chapter_id: "chapter-mks",
    kta_number: "KTA-001",
    full_name: "Andi Makassar",
    registration_status: "registered",
    license_level: "AFC_B",
    license_status: "verified",
  },
  {
    id: "profile-2",
    coach_user_id: "coach-2",
    chapter_id: "chapter-gowa",
    kta_number: "KTA-002",
    full_name: "Budi Gowa",
    registration_status: "pending",
    license_level: "PSSI_D",
    license_status: "pending",
  },
];

describe("APSSI portal filters", () => {
  it("filters province and 24 kab/kota chapters from the region seed", () => {
    expect(filterApssiChapters(southSulawesiApssiChapters, "provinsi")).toHaveLength(1);
    expect(filterApssiChapters(southSulawesiApssiChapters, "kab_kota")).toHaveLength(24);
    expect(
      filterApssiChapters(southSulawesiApssiChapters, "kab_kota").map(
        ({ cityRegency }) => cityRegency,
      ),
    ).toContain("Kota Makassar");
  });

  it("combines chapter, license, KTA number and coach name filters", () => {
    expect(filterCoachApssiProfiles(profiles, { chapterId: "chapter-gowa" })).toEqual([
      profiles[1],
    ]);
    expect(filterCoachApssiProfiles(profiles, { licenseLevel: "AFC_B" })).toEqual([profiles[0]]);
    expect(filterCoachApssiProfiles(profiles, { query: "kta-002" })).toEqual([profiles[1]]);
    expect(filterCoachApssiProfiles(profiles, { query: "andi" })).toEqual([profiles[0]]);
    expect(
      filterCoachApssiProfiles(profiles, { chapterId: "chapter-gowa", licenseLevel: "AFC_B" }),
    ).toEqual([]);
  });
});

describe("APSSI Komdis form flow", () => {
  it("requires a target, decision number and reason, then normalizes form values", () => {
    expect(() =>
      buildSanctionInput({
        targetType: "coach",
        targetId: "",
        targetName: "",
        violationCategory: "indisipliner_lainnya",
        sanctionType: "teguran",
        skDecisionNumber: " ",
        reason: " ",
        endDate: "",
      }),
    ).toThrow("Pilih target sanksi");

    expect(
      buildSanctionInput({
        targetType: "coach",
        targetId: "coach-1",
        targetName: "Andi Makassar",
        violationCategory: "kekerasan_etika",
        sanctionType: "skorsing_sementara",
        skDecisionNumber: " SK-APSSI/2026/001 ",
        reason: " Pelanggaran etik ",
        endDate: "2026-12-31",
      }),
    ).toMatchObject({
      targetType: "coach",
      targetId: "coach-1",
      issuerOrg: "apssi_provinsi",
      skDecisionNumber: "SK-APSSI/2026/001",
      reason: "Pelanggaran etik",
      endDate: "2026-12-31",
    });
  });

  it("sends a valid Komdis decision through the sanction RPC", async () => {
    supabaseMock.rpc.mockResolvedValue({ data: "sanction-1", error: null });
    const input = buildSanctionInput({
      targetType: "club",
      targetId: "club-1",
      targetName: "SSB Garuda",
      violationCategory: "pencurian_umur",
      sanctionType: "banned_permanen",
      skDecisionNumber: "SK-APSSI/2026/002",
      reason: "Pelanggaran terbukti.",
      endDate: null,
    });
    await expect(issueSanction(input)).resolves.toBe("sanction-1");
    expect(supabaseMock.rpc).toHaveBeenCalledWith(
      "issue_disciplinary_sanction",
      expect.objectContaining({
        p_target_type: "club",
        p_target_id: "club-1",
        p_sk_decision_number: "SK-APSSI/2026/002",
      }),
    );
  });
});

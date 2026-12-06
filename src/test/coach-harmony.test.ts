import { beforeEach, describe, expect, it, vi } from "vitest";

const supabaseMock = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({ supabase: supabaseMock }));

import {
  fetchClubCoaches,
  fetchCoachEligibility,
} from "../lib/coach-harmony";

function tableQuery(result: { data: unknown[]; error: unknown }) {
  const query: any = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    in: vi.fn(() => query),
    order: vi.fn(() => query),
    then(resolve: (value: unknown) => unknown) {
      return Promise.resolve(result).then(resolve);
    },
  };
  return query;
}

describe("coach APSSI/PSSI/SSB harmony", () => {
  beforeEach(() => vi.clearAllMocks());

  it("marks a coach eligible when club, KTA, license, and sanctions are valid", async () => {
    supabaseMock.rpc.mockResolvedValue({
      data: {
        is_eligible: true,
        club_member: { is_valid: true, role: "coach" },
        apssi_kta: { is_valid: true, status: "registered", kta_number: "KTA-001" },
        pssi_license: { is_valid: true, level: "PSSI_D", number: "LIC-001" },
        sanction: { is_banned: false, sk_number: null, end_date: null },
        ineligibility_reasons: [],
      },
      error: null,
    });

    const result = await fetchCoachEligibility("coach-1", "club-1");
    expect(result.is_eligible).toBe(true);
    expect(result.apssi_kta.kta_number).toBe("KTA-001");
  });

  it("returns active Komdis sanction details and blocks eligibility", async () => {
    supabaseMock.rpc.mockResolvedValue({
      data: {
        is_eligible: false,
        club_member: { is_valid: true, role: "coach" },
        apssi_kta: { is_valid: true, status: "registered", kta_number: "KTA-002" },
        pssi_license: { is_valid: true, level: "AFC_C", number: "LIC-002" },
        sanction: { is_banned: true, sk_number: "SK-KOMDIS-2026-01", end_date: "2027-01-31" },
        ineligibility_reasons: ["Pelatih sedang terkena sanksi Komdis SK-KOMDIS-2026-01."],
      },
      error: null,
    });

    const result = await fetchCoachEligibility("coach-2", "club-1");
    expect(result.is_eligible).toBe(false);
    expect(result.sanction).toMatchObject({ is_banned: true, sk_number: "SK-KOMDIS-2026-01" });
  });

  it("blocks DSP saving when the PSSI license is missing or unverified", async () => {
    supabaseMock.rpc.mockResolvedValue({
      data: {
        is_eligible: false,
        club_member: { is_valid: true, role: "coach" },
        apssi_kta: { is_valid: true, status: "registered", kta_number: "KTA-003" },
        pssi_license: { is_valid: false, level: null, number: null },
        sanction: { is_banned: false, sk_number: null, end_date: null },
        ineligibility_reasons: ["Lisensi PSSI belum terverifikasi atau telah kedaluwarsa."],
      },
      error: null,
    });

    const result = await fetchCoachEligibility("coach-3", "club-1");
    expect(result.is_eligible).toBe(false);
    expect(result.ineligibility_reasons[0]).toContain("Lisensi PSSI");
  });

  it("maps club coach APSSI, PSSI, sanction, and eligibility status", async () => {
    supabaseMock.from.mockImplementation((table: string) => {
      if (table === "club_members") return tableQuery({ data: [{ user_id: "coach-1", role: "coach" }], error: null });
      if (table === "profiles") return tableQuery({ data: [{ id: "coach-1", display_name: "Pelatih A", photo_url: null }], error: null });
      if (table === "coach_apssi_profiles") return tableQuery({ data: [{ coach_user_id: "coach-1", full_name: "Pelatih A", kta_number: "KTA-123", registration_status: "registered" }], error: null });
      if (table === "coach_licenses") return tableQuery({ data: [{ coach_user_id: "coach-1", license_level: "PSSI_D", license_number: "LIC-123", status: "verified", expiry_date: "2099-12-31" }], error: null });
      if (table === "disciplinary_sanctions") return tableQuery({ data: [], error: null });
      throw new Error(`Unexpected table ${table}`);
    });

    const coaches = await fetchClubCoaches("club-1");
    expect(coaches).toHaveLength(1);
    expect(coaches[0]).toMatchObject({
      name: "Pelatih A",
      kta_number: "KTA-123",
      apssi_status: "registered",
      license_level: "PSSI_D",
      license_status: "verified",
      harmony_status: "eligible",
      sanction_active: false,
    });
  });
});

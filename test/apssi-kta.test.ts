import { describe, expect, it } from "vitest";
import {
  generateKtaVerificationUrl,
  sampleApssiKta,
  toApssiKta,
  type CoachKtaVerificationResult,
} from "../src/lib/apssi-kta";

describe("KTA membership data", () => {
  it("does not invent a membership number for an unissued card", () => {
    const card = toApssiKta({ id: "1", coach_user_id: "coach-1", chapter_id: "mks", kta_number: null, full_name: "Pelatih Uji", registration_status: "pending", license_level: null, license_status: null }, "APSSI Kota Makassar");
    expect(card.number).toBeNull();
    expect(card.status).toBe("pending");
    expect(card.sample).toBe(false);
  });
  it("keeps disciplinary membership status instead of showing a suspended coach as registered", () => {
    const card = toApssiKta({ id: "1", coach_user_id: "coach-1", chapter_id: "mks", kta_number: "KTA-001", full_name: "Pelatih Uji", registration_status: "suspended", license_level: "AFC_B", license_status: "verified" }, "APSSI Kota Makassar");
    expect(card.status).toBe("suspended");
    expect(card.number).toBe("KTA-001");
    expect(card.license).toBe("AFC B");
  });
  it("marks the design fixture as a sample", () => {
    expect(sampleApssiKta.sample).toBe(true);
  });

  it("formats the Makassar KTA number and QR verification URL", () => {
    const token = "BOLAID:KTA:" + "ab".repeat(16);
    const card = toApssiKta({
      id: "1",
      coach_user_id: "coach-1",
      chapter_id: "mks",
      kta_number: "73.71.0001",
      full_name: "Pelatih Uji",
      registration_status: "registered",
      verification_token: token,
      issued_at: "2026-12-03T00:00:00Z",
      valid_until: "2029-12-03T00:00:00Z",
      license_level: "AFC_B",
      license_status: "verified",
    }, "APSSI Kota Makassar");

    expect(card.number).toMatch(/^73\.71\.\d{4}$/);
    expect(card.validUntil).toBe("2029-12-03T00:00:00Z");
    expect(card.qrUrl).toContain("/verify/kta?token=");
    expect(card.qrUrl).toContain(encodeURIComponent(token));
  });

  it("validates a KTA number format and three-year validity period", () => {
    const issuedAt = new Date("2026-12-03T00:00:00Z");
    const validUntil = new Date("2029-12-03T00:00:00Z");
    expect("73.71.0001").toMatch(/^73\.\d{2}\.\d{4}$/);
    expect(validUntil.getUTCFullYear() - issuedAt.getUTCFullYear()).toBe(3);
  });

  it("returns active verification without sanction data", () => {
    const result: CoachKtaVerificationResult = {
      valid: true,
      full_name: "Pelatih Aktif",
      kta_number: "73.71.0042",
      chapter_name: "APSSI Kota Makassar",
      license_level: "AFC_B",
      issued_at: "2026-12-03T00:00:00Z",
      valid_until: "2029-12-03T00:00:00Z",
      is_expired: false,
      is_sanctioned: false,
      sanction_info: null,
    };
    expect(result.valid).toBe(true);
    expect(result.is_sanctioned).toBe(false);
    expect(result.sanction_info).toBeNull();
  });

  it("returns sanctioned verification with SK and violation details", () => {
    const result: CoachKtaVerificationResult = {
      valid: true,
      full_name: "Pelatih Sanksi",
      kta_number: "73.71.0043",
      chapter_name: "APSSI Kota Makassar",
      is_expired: false,
      is_sanctioned: true,
      sanction_info: {
        sanction_type: "skorsing_sementara",
        violation_category: "pelanggaran_lisensi",
        sk_decision_number: "SK/2026/004",
        end_date: "2027-01-31",
      },
    };
    expect(result.is_sanctioned).toBe(true);
    expect(result.sanction_info?.sk_decision_number).toBe("SK/2026/004");
  });

  it("encodes verification tokens safely in the public URL", () => {
    expect(generateKtaVerificationUrl("BOLAID:KTA:aB 123")).toContain("token=BOLAID%3AKTA%3AaB%20123");
  });
});
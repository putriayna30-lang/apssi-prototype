import { describe, expect, it } from "vitest";
import {
  evaluateCoachJobApplicationSubmission,
  evaluateCoachJobEligibility,
  isValidCoachJobRecruitmentStatus,
} from "../src/lib/coach-jobs";

describe("Coach job market eligibility", () => {
  it("rejects a coach without an active KTA", () => {
    const result = evaluateCoachJobEligibility({ ktaRegistered: false });
    expect(result.eligible).toBe(false);
    expect(result.reason).toBe("Wajib KTA APSSI Aktif");
  });

  it("rejects a coach with an active disciplinary sanction", () => {
    const result = evaluateCoachJobEligibility({
      ktaRegistered: true,
      ktaNumber: "73.71.0001",
      ktaValidUntil: "2029-12-03",
      licenseLevel: "AFC_B",
      isSanctioned: true,
    });
    expect(result.eligible).toBe(false);
    expect(result.reason).toContain("sanksi Komdis");
  });

  it("allows a coach with valid KTA and a clean disciplinary status", () => {
    const result = evaluateCoachJobEligibility({
      ktaRegistered: true,
      ktaNumber: "73.71.0001",
      ktaValidUntil: "2029-12-03",
      licenseLevel: "AFC_B",
      isSanctioned: false,
      now: new Date("2026-12-03T00:00:00Z"),
    });
    expect(result).toEqual({ eligible: true, ktaNumber: "73.71.0001", licenseLevel: "AFC_B" });
  });

  it("rejects expired and closed job postings", () => {
    const eligible = evaluateCoachJobEligibility({
      ktaRegistered: true,
      ktaNumber: "73.71.0001",
      licenseLevel: "AFC_B",
      isSanctioned: false,
    });

    expect(evaluateCoachJobApplicationSubmission({
      jobStatus: "closed",
      deadline: "2026-12-31",
      eligibility: eligible,
      now: new Date("2026-12-03T00:00:00Z"),
    })).toEqual({ eligible: false, reason: "Lowongan sudah ditutup" });

    expect(evaluateCoachJobApplicationSubmission({
      jobStatus: "open",
      deadline: "2026-12-02",
      eligibility: eligible,
      now: new Date("2026-12-03T00:00:00Z"),
    })).toEqual({ eligible: false, reason: "Lowongan sudah kedaluwarsa" });
  });

  it("allows an open job before deadline when the coach is eligible", () => {
    const eligible = evaluateCoachJobEligibility({
      ktaRegistered: true,
      ktaNumber: "73.71.0001",
      licenseLevel: "AFC_B",
    });
    expect(evaluateCoachJobApplicationSubmission({
      jobStatus: "open",
      deadline: "2026-12-31",
      eligibility: eligible,
      now: new Date("2026-12-03T00:00:00Z"),
    }).eligible).toBe(true);
  });

  it("validates recruitment statuses available to SSB evaluators", () => {
    expect(isValidCoachJobRecruitmentStatus("shortlisted")).toBe(true);
    expect(isValidCoachJobRecruitmentStatus("interview")).toBe(true);
    expect(isValidCoachJobRecruitmentStatus("accepted")).toBe(true);
    expect(isValidCoachJobRecruitmentStatus("rejected")).toBe(true);
    expect(isValidCoachJobRecruitmentStatus("submitted")).toBe(false);
    expect(isValidCoachJobRecruitmentStatus("withdrawn")).toBe(false);
  });
});

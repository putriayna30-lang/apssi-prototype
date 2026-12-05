import { describe, expect, it } from "vitest";
import { validateCoachCvCompleteness } from "../src/lib/apssi";
import {
  buildCoachApplicationSnapshot,
  filterCoachJobPostings,
  type JobPosting,
} from "../src/lib/coach-jobs";

const completeCv = {
  headline: "Head Coach SSB",
  bio: "Pelatih pembinaan usia muda.",
  domicile: "Kota Makassar",
  specializations: ["Youth Development"],
  targetAgeGroups: ["U14"],
  experienceCount: 2,
  hasVerifiedLicense: true,
};

const posting = (overrides: Partial<JobPosting> = {}): JobPosting => ({
  id: "job-1",
  club_id: "club-1",
  title: "Pelatih U14",
  employment_type: "full_time",
  age_groups: ["U14"],
  min_license: "AFC_C",
  preferred_chapter_id: "chapter-mks",
  preferred_chapter_name: "Kota Makassar",
  location_details: "Makassar",
  salary_range: "Rp5–7 juta",
  description: "Pembinaan pemain usia muda.",
  requirements: null,
  deadline: "2027-01-30",
  status: "open",
  created_by: "club-admin",
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
  ...overrides,
});

describe("Coach CV and job application data", () => {
  it("reports a complete CV when required profile, experience, and license data exist", () => {
    expect(validateCoachCvCompleteness(completeCv)).toEqual({
      complete: true,
      percentage: 100,
      missing: [],
    });
  });

  it("identifies missing CV sections and computes completion percentage", () => {
    const result = validateCoachCvCompleteness({ headline: "Pelatih Uji", experienceCount: 0 });
    expect(result.complete).toBe(false);
    expect(result.missing).toContain("bio");
    expect(result.missing).toContain("verified_license");
    expect(result.percentage).toBeLessThan(50);
  });

  it("builds an automatic application snapshot with CV, active license, and experience", () => {
    const snapshot = buildCoachApplicationSnapshot({
      ktaNumber: "73.71.0012",
      headline: "Head Coach SSB",
      bio: "Fokus pengembangan pemain muda.",
      domicile: "Kota Makassar",
      specializations: ["Youth Development"],
      targetAgeGroups: ["U14", "U16"],
      verifiedLicenses: [{ license_level: "AFC_B", license_number: "LIC-12", expiry_date: "2028-12-31" }],
      experiences: [{
        organization_name: "SSB Garuda",
        role_title: "Pelatih Kepala",
        age_group: "U14",
        start_year: 2022,
        end_year: null,
      }],
      achievements: [{ title: "Juara regional", year: 2025, description: null }],
    });

    expect(snapshot).toContain('"kta_number":"73.71.0012"');
    expect(snapshot).toContain('"license_level":"AFC_B"');
    expect(snapshot).toContain('"organization_name":"SSB Garuda"');
    expect(snapshot).toContain('"title":"Juara regional"');
    expect(snapshot).not.toContain("phone_contact");
    expect(snapshot).not.toContain("verification_token");
  });

  it("filters postings by keyword, work type, license floor, and APSSI district", () => {
    const makassar = posting();
    const gowaPartTime = posting({
      id: "job-2",
      title: "Asisten Pelatih",
      employment_type: "part_time",
      min_license: "GRASSROOTS",
      preferred_chapter_id: "chapter-gowa",
      preferred_chapter_name: "Gowa",
    });

    expect(filterCoachJobPostings([makassar, gowaPartTime], {
      query: "U14",
      employmentType: "full_time",
      minLicense: "AFC_C",
      chapterId: "chapter-mks",
    })).toEqual([makassar]);
  });
});
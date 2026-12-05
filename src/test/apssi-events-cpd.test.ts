import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { assertApssiLetterInput, LETTER_TYPES, type LetterType } from "@/lib/apssi-letters";
import { assertApssiEventInput } from "@/lib/apssi-events";

describe("APSSI letters", () => {
  it("validates letter type and required registration fields", () => {
    const validTypes = LETTER_TYPES.map((item) => item.value);
    expect(validTypes).toContain("sk_kepengurusan");
    expect(validTypes).toContain("surat_edaran");

    expect(() => assertApssiLetterInput({
      chapter_id: "chapter-1",
      letter_number: "SK/001",
      title: "Surat Keputusan Kepengurusan",
      letter_type: "sk_kepengurusan" as LetterType,
      issue_date: "2026-12-08",
      signer_name: "Ketua APSSI",
      signer_position: "Ketua",
    })).not.toThrow();

    expect(() => assertApssiLetterInput({
      chapter_id: "chapter-1",
      letter_number: "",
      title: "",
      letter_type: "lainnya",
      issue_date: "2026-12-08",
      signer_name: "",
      signer_position: "",
    })).toThrow();
  });
});

describe("APSSI events and CPD", () => {
  it("validates event creation and participant registration prerequisites", () => {
    expect(() => assertApssiEventInput({
      title: "Coaching Clinic 4-3-3",
      venue: "Stadion Andi Mattalatta",
      start_date: "2026-12-12T08:00:00.000Z",
      end_date: "2026-12-12T16:00:00.000Z",
      quota: 50,
      cpd_points: 8,
    })).not.toThrow();

    expect(() => assertApssiEventInput({
      title: "Event Salah",
      venue: "Makassar",
      start_date: "2026-12-12T16:00:00.000Z",
      end_date: "2026-12-12T08:00:00.000Z",
      quota: -1,
      cpd_points: 0,
    })).toThrow();
  });

  it("uses atomic QR check-in and prevents CPD double counting", () => {
    const migration = readFileSync("supabase/migrations/20261208000000_apssi_administration_events_and_cpd.sql", "utf8");
    expect(migration).toContain("CREATE OR REPLACE FUNCTION public.check_in_event_participant");
    expect(migration).toContain("registration_status='attended'");
    expect(migration).toContain("NOT EXISTS (SELECT 1 FROM public.coach_cpd_records");
    expect(migration).toContain("UNIQUE(coach_user_id, event_id)");
  });

  it("requires safe public certificate verification and excludes private PII", () => {
    const migration = readFileSync("supabase/migrations/20261208000000_apssi_administration_events_and_cpd.sql", "utf8");
    expect(migration).toContain("CREATE OR REPLACE FUNCTION public.verify_apssi_certificate(p_token text)");
    expect(migration).toContain("certificate_no");
    expect(migration).toContain("recipient_name");
    expect(migration).not.toMatch(/nik|phone|nomor_telepon|phone_number/i);
  });

  it("includes the private document bucket, event tables, and RPC certificates", () => {
    const migration = readFileSync("supabase/migrations/20261208000000_apssi_administration_events_and_cpd.sql", "utf8");
    expect(migration).toContain("apssi-documents");
    expect(migration).toContain("public.apssi_letters");
    expect(migration).toContain("public.apssi_events");
    expect(migration).toContain("public.apssi_event_registrations");
    expect(migration).toContain("public.coach_cpd_records");
    expect(migration).toContain("public.apssi_certificates");
    expect(migration).toContain("CREATE OR REPLACE FUNCTION public.issue_event_certificates");
  });
});

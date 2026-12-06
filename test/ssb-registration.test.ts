import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { assertRegisterClubPayload, canResubmitClubDocs } from "@/lib/ssb-registration";

describe("SSB registration payload", () => {
  it("requires name, city, contact name, and WhatsApp number", () => {
    expect(() => assertRegisterClubPayload({
      name: "",
      city: "Makassar",
      contact_name: "Budi",
      contact_phone: "628123",
    })).toThrow("Nama SSB wajib diisi.");

    expect(() => assertRegisterClubPayload({
      name: "SSB Harapan",
      city: "",
      contact_name: "Budi",
      contact_phone: "628123",
    })).toThrow("Kota/Kabupaten wajib diisi.");

    expect(() => assertRegisterClubPayload({
      name: "SSB Harapan",
      city: "Makassar",
      contact_name: "",
      contact_phone: "628123",
    })).toThrow("Nama penanggung jawab wajib diisi.");

    expect(() => assertRegisterClubPayload({
      name: "SSB Harapan",
      city: "Makassar",
      contact_name: "Budi",
      contact_phone: "",
    })).toThrow("Nomor WhatsApp resmi wajib diisi.");
  });

  it("allows resubmit only for club admin, owner, or applicant", () => {
    expect(canResubmitClubDocs("admin", null, "user-1")).toBe(true);
    expect(canResubmitClubDocs("owner", null, "user-1")).toBe(true);
    expect(canResubmitClubDocs("coach", "user-1", "user-1")).toBe(true);
    expect(canResubmitClubDocs("coach", "user-2", "user-1")).toBe(false);
  });

  it("contains status transitions, notification delivery, and coach membership automation", () => {
    const migration = readFileSync(
      "supabase/migrations/20261206140000_ssb_registration_and_verification.sql",
      "utf8",
    );

    expect(migration).toContain("p_status NOT IN ('verified', 'rejected')");
    expect(migration).toContain("A rejection reason is required");
    expect(migration).toContain("INSERT INTO public.notifications");
    expect(migration).toContain("Verifikasi SSB Disetujui");
    expect(migration).toContain("Verifikasi SSB Memerlukan Perbaikan");
    expect(migration).toContain("VALUES (v_posting.club_id, v_application.coach_user_id, 'coach')");
  });

  it("does not grant global organizer access when a club application is submitted", () => {
    const migration = readFileSync(
      "supabase/migrations/20261219000000_role_intent_onboarding_authority_gates.sql",
      "utf8",
    );

    expect(migration).toContain("INSERT INTO public.club_members (club_id, user_id, role)");
    expect(migration).not.toContain("VALUES (v_user_id, 'organizer')");
  });

  it("keeps IDClub search verified-only and membership behind admin approval", () => {
    const migration = readFileSync(
      "supabase/migrations/20261220000000_club_idclub_invite_join_flow.sql",
      "utf8",
    );
    const drizzleMigration = readFileSync(
      "drizzle/migrations/0057_club_idclub_invite_join_flow.sql",
      "utf8",
    );
    const requestFunction = migration.split("CREATE OR REPLACE FUNCTION public.request_club_membership(")[1]
      ?.split("CREATE OR REPLACE FUNCTION public.review_club_membership_request(")[0] ?? "";

    expect(drizzleMigration.replaceAll(/\s+/g, " ").trim()).toBe(
      migration.replaceAll(/\s+/g, " ").trim(),
    );
    expect(migration).toContain("CREATE UNIQUE INDEX IF NOT EXISTS clubs_club_code_uidx");
    expect(migration).toContain("AND legal_status = 'verified'");
    expect(migration).toContain("IF NEW.legal_status = 'verified' AND NEW.verified IS TRUE");
    expect(migration).toContain("NEW.club_code := NULL");
    expect(migration).toContain("club.legal_status = 'verified'");
    expect(migration).toContain("club.verified IS TRUE");
    expect(requestFunction).toContain("INSERT INTO public.club_join_requests");
    expect(requestFunction).not.toContain("INSERT INTO public.club_members");
    expect(migration).toContain("public.is_club_member(v_request.club_id, 'admin')");
    expect(migration).toContain("extensions.digest(v_token, 'sha256')");
    expect(migration).toContain("v_invitation.invited_email <> v_email");
    expect(migration).toContain("REVOKE ALL ON TABLE public.club_invitations FROM PUBLIC, anon, authenticated");
  });
});

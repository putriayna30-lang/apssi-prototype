import { beforeEach, describe, expect, it, vi } from "vitest";
import { validateCoachKtaDocuments, validateCoachKtaIdentity } from "@/lib/coach-lifecycle";

const supabaseMocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  storageFrom: vi.fn(),
  upload: vi.fn(),
}));

vi.mock("@/integrations/supabase/discipline.types", () => ({
  disciplineSupabase: {
    rpc: supabaseMocks.rpc,
    from: supabaseMocks.from,
  },
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    storage: { from: supabaseMocks.storageFrom },
  },
}));

import {
  reviewCoachKtaApplication,
  submitCoachKtaApplication,
  uploadCoachDocument,
} from "@/lib/apssi";

beforeEach(() => {
  supabaseMocks.rpc.mockReset();
  supabaseMocks.from.mockReset();
  supabaseMocks.upload.mockReset().mockResolvedValue({ data: { path: "stored" }, error: null });
  supabaseMocks.storageFrom.mockReturnValue({ upload: supabaseMocks.upload });
});

describe("coach KTA multi-tier application", () => {
  it("uploads files under the user's private folders and submits license metadata", async () => {
    supabaseMocks.rpc.mockResolvedValue({
      data: { success: true, profile_id: "profile-1", registration_status: "pending_dpc" },
      error: null,
    });
    const photo = new File(["photo"], "portrait.png", { type: "image/png" });
    const identity = new File(["identity"], "identity.pdf", { type: "application/pdf" });
    const certificate = new File(["certificate"], "license.pdf", { type: "application/pdf" });
    const photoPath = await uploadCoachDocument("coach-1", "photo", photo);
    const identityPath = await uploadCoachDocument("coach-1", "identity", identity);
    const certificatePath = await uploadCoachDocument("coach-1", "license", certificate);

    const application = await submitCoachKtaApplication({
      chapterId: "chapter-1",
      fullName: "Coach Example",
      nik: "1234567890123456",
      birthDate: "1990-01-01",
      birthPlace: "Makassar",
      gender: "male",
      photoUrl: photoPath,
      idCardUrl: identityPath,
      phoneContact: "08123456789",
      licenseDocUrl: certificatePath,
      licenseLevel: "AFC_C",
      licenseNumber: "AFC-C-2024-01",
      issuedYear: 2024,
      expiryDate: "2028-12-31",
    });

    expect(application).toMatchObject({
      success: true,
      profile_id: "profile-1",
      registration_status: "pending_dpc",
    });
    expect(supabaseMocks.storageFrom).toHaveBeenCalledWith("coach-documents");
    expect(supabaseMocks.upload).toHaveBeenCalledTimes(3);
    expect(supabaseMocks.upload.mock.calls.map(([path]) => path)).toEqual([
      expect.stringMatching(/^coach-1\/photo\//),
      expect.stringMatching(/^coach-1\/identity\//),
      expect.stringMatching(/^coach-1\/license\//),
    ]);
    expect(supabaseMocks.rpc).toHaveBeenCalledWith("submit_coach_kta_application", {
      _chapter_id: "chapter-1",
      _full_name: "Coach Example",
      _nik: "1234567890123456",
      _birth_date: "1990-01-01",
      _birth_place: "Makassar",
      _gender: "male",
      _photo_url: photoPath,
      _id_card_url: identityPath,
      _phone_contact: "08123456789",
      _license_doc_url: certificatePath,
      _license_level: "AFC_C",
      _license_number: "AFC-C-2024-01",
      _issued_year: 2024,
      _expiry_date: "2028-12-31",
    });
  });

  it("transitions from DPC verification to DPD approval", async () => {
    supabaseMocks.rpc
      .mockResolvedValueOnce({ data: { registration_status: "verified_dpc" }, error: null })
      .mockResolvedValueOnce({
        data: { registration_status: "registered", kta_number: "73.06.0001" },
        error: null,
      });

    const verified = await reviewCoachKtaApplication(
      "profile-1",
      "verify_dpc",
      undefined,
      "Berkas sesuai",
    );
    const approved = await reviewCoachKtaApplication("profile-1", "approve_dpd");

    expect(verified).toMatchObject({ registration_status: "verified_dpc" });
    expect(approved).toMatchObject({ registration_status: "registered", kta_number: "73.06.0001" });
    expect(supabaseMocks.rpc.mock.calls.map(([, args]) => args)).toEqual([
      {
        _profile_id: "profile-1",
        _action: "verify_dpc",
        _rejection_reason: null,
        _notes: "Berkas sesuai",
      },
      {
        _profile_id: "profile-1",
        _action: "approve_dpd",
        _rejection_reason: null,
        _notes: null,
      },
    ]);
  });

  it("requires a 16-digit NIK and both mandatory documents", () => {
    expect(validateCoachKtaIdentity({ nik: "1234", birthDate: "1990-01-01" })).toMatch(/16 angka/);
    expect(
      validateCoachKtaIdentity({ nik: "1234567890123456", birthDate: "1990-01-01" }),
    ).toBeNull();
    expect(validateCoachKtaDocuments({ hasPhoto: false, hasIdentityDocument: true })).toMatch(
      /Pas foto/,
    );
    expect(validateCoachKtaDocuments({ hasPhoto: true, hasIdentityDocument: false })).toMatch(
      /identitas/,
    );
    expect(validateCoachKtaDocuments({ hasPhoto: true, hasIdentityDocument: true })).toBeNull();
  });
});

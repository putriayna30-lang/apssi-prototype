import { supabase } from "@/integrations/supabase/client";

export const clubLegalStatuses = ["unverified", "pending", "verified", "rejected"] as const;
export const coachLicenseStatuses = ["pending", "verified", "rejected"] as const;

export type ClubLegalStatus = (typeof clubLegalStatuses)[number];
export type CoachLicenseStatus = (typeof coachLicenseStatuses)[number];

export function isClubLegalStatus(status: string): status is ClubLegalStatus {
  return clubLegalStatuses.includes(status as ClubLegalStatus);
}

export function isCoachLicenseStatus(status: string): status is CoachLicenseStatus {
  return coachLicenseStatuses.includes(status as CoachLicenseStatus);
}

export function assertAssociationAdmin(isAdmin: boolean): asserts isAdmin {
  if (!isAdmin) throw new Error("Hak verifikasi hanya tersedia untuk admin asosiasi.");
}

async function requireAssociationAdmin() {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!userData.user) throw new Error("Silakan masuk dengan akun admin asosiasi.");

  const { data: isAdmin, error } = await supabase.rpc("has_role", {
    _user_id: userData.user.id,
    _role: "admin",
  });
  if (error) throw error;
  assertAssociationAdmin(isAdmin);
}

export async function fetchVerificationQueue() {
  await requireAssociationAdmin();

  const [clubs, licenses] = await Promise.all([
    supabase
      .from("clubs")
      .select("id, name, city, registration_number, document_url, legal_status, verified, created_at")
      .in("legal_status", ["pending", "unverified"])
      .order("created_at"),
    supabase
      .from("coach_licenses")
      .select("id, coach_name, club_id, license_level, license_number, issued_year, expiry_date, status, created_at, clubs(name, city)")
      .eq("status", "pending")
      .order("created_at"),
  ]);

  if (clubs.error) throw clubs.error;
  if (licenses.error) throw licenses.error;
  return { clubs: clubs.data, licenses: licenses.data };
}

async function reviewClub(clubId: string, status: "verified" | "rejected", reason?: string) {
  await requireAssociationAdmin();
  const { error } = await supabase.rpc("review_club_verification", {
    p_club_id: clubId,
    p_status: status,
    p_reason: reason ?? null,
  });
  if (error) throw error;
}

async function reviewCoachLicense(licenseId: string, status: "verified" | "rejected", reason?: string) {
  await requireAssociationAdmin();
  const { error } = await supabase.rpc("review_coach_license", {
    p_license_id: licenseId,
    p_status: status,
    p_reason: reason ?? null,
  });
  if (error) throw error;
}

export const approveClubVerification = (clubId: string) => reviewClub(clubId, "verified");
export const rejectClubVerification = (clubId: string, reason: string) =>
  reviewClub(clubId, "rejected", reason);
export const approveCoachLicense = (licenseId: string) => reviewCoachLicense(licenseId, "verified");
export const rejectCoachLicense = (licenseId: string, reason: string) =>
  reviewCoachLicense(licenseId, "rejected", reason);
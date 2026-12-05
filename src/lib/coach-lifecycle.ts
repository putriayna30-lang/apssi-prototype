export const VERIFIED_COACH_LICENSE_STATUS = "verified";

export const coachLicenseLevels = [
  "AFC_PRO",
  "AFC_A",
  "AFC_B",
  "AFC_C",
  "PSSI_D",
  "GRASSROOTS",
] as const;

export type CoachLicenseLevel = (typeof coachLicenseLevels)[number];

export type CoachLicenseSubmissionInput = {
  coachUserId: string;
  coachName: string;
  licenseLevel: CoachLicenseLevel;
  licenseNumber: string;
  issuedYear: number;
  expiryDate?: string | null;
};

export function buildCoachLicenseSubmission(input: CoachLicenseSubmissionInput) {
  const licenseNumber = input.licenseNumber.trim();
  if (!input.coachUserId || !input.coachName.trim()) {
    throw new Error("Profil pelatih belum lengkap.");
  }
  if (!licenseNumber) throw new Error("Nomor lisensi wajib diisi.");
  if (!coachLicenseLevels.includes(input.licenseLevel)) {
    throw new Error("Tingkat lisensi tidak valid.");
  }
  if (
    !Number.isInteger(input.issuedYear) ||
    input.issuedYear < 1950 ||
    input.issuedYear > new Date().getFullYear()
  ) {
    throw new Error("Tahun terbit lisensi tidak valid.");
  }
  if (input.expiryDate && Number.isNaN(Date.parse(input.expiryDate))) {
    throw new Error("Tanggal kedaluwarsa tidak valid.");
  }

  return {
    coach_user_id: input.coachUserId,
    coach_name: input.coachName.trim(),
    license_level: input.licenseLevel,
    license_number: licenseNumber,
    issued_year: input.issuedYear,
    expiry_date: input.expiryDate || null,
    status: "pending" as const,
  };
}

export function validateCoachKtaIdentity(input: { nik: string; birthDate: string }): string | null {
  if (!/^\d{16}$/.test(input.nik.trim())) return "NIK harus terdiri dari 16 angka.";
  if (!input.birthDate || Number.isNaN(Date.parse(input.birthDate))) {
    return "Tanggal lahir wajib diisi dengan benar.";
  }
  if (input.birthDate > new Date().toISOString().slice(0, 10)) {
    return "Tanggal lahir tidak boleh di masa depan.";
  }
  return null;
}

export function validateCoachKtaDocuments(input: {
  hasPhoto: boolean;
  hasIdentityDocument: boolean;
}): string | null {
  if (!input.hasPhoto) return "Pas foto resmi wajib diunggah.";
  if (!input.hasIdentityDocument) return "Scan identitas wajib diunggah.";
  return null;
}

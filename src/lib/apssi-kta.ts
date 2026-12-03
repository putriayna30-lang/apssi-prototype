import type { CoachApssiProfile } from "@/lib/apssi";

export type KtaApplicationStatus = "draft" | "pending" | "registered" | "rejected" | "suspended" | "banned";

export type CoachKtaVerificationResult = {
  valid: boolean;
  message?: string;
  full_name?: string;
  kta_number?: string;
  chapter_name?: string;
  chapter_code?: string;
  license_level?: string | null;
  registration_status?: KtaApplicationStatus;
  issued_at?: string | null;
  valid_until?: string | null;
  is_expired?: boolean;
  is_sanctioned?: boolean;
  sanction_info?: {
    sanction_type: string;
    violation_category: string;
    sk_decision_number: string;
    end_date: string | null;
  } | null;
};

export type ApssiKtaDetails = {
  name: string;
  number: string | null;
  chapter: string;
  license: string | null;
  status: KtaApplicationStatus;
  sample: boolean;
  verificationToken?: string | null;
  validUntil?: string | null;
  qrUrl?: string | undefined;
};

export const sampleApssiKta: ApssiKtaDetails = {
  name: "Andi Pratama",
  number: "CONTOH · 73.71.0001",
  chapter: "APSSI Kota Makassar",
  license: "AFC B",
  status: "registered",
  sample: true,
};

export function generateKtaVerificationUrl(token: string): string {
  if (typeof window === "undefined") return `/verify/kta?token=${encodeURIComponent(token)}`;
  return `${window.location.origin}/verify/kta?token=${encodeURIComponent(token)}`;
}

export function toApssiKta(profile: CoachApssiProfile, chapter: string): ApssiKtaDetails {
  return {
    name: profile.full_name,
    number: profile.kta_number,
    chapter,
    license: profile.license_level?.replaceAll("_", " ") ?? null,
    status: profile.registration_status as KtaApplicationStatus,
    sample: false,
    verificationToken: profile.verification_token ?? null,
    validUntil: profile.valid_until ?? null,
    qrUrl: profile.verification_token ? generateKtaVerificationUrl(profile.verification_token) : undefined,
  };
}

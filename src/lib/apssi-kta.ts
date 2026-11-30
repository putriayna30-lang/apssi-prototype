import type { CoachApssiProfile } from "@/lib/apssi";

export type ApssiKtaDetails = {
  name: string;
  number: string | null;
  chapter: string;
  license: string | null;
  status: string;
  sample: boolean;
};

export const sampleApssiKta: ApssiKtaDetails = {
  name: "Andi Pratama",
  number: "CONTOH · 73.71.0001",
  chapter: "APSSI Kota Makassar",
  license: "AFC B",
  status: "registered",
  sample: true,
};

export function toApssiKta(profile: CoachApssiProfile, chapter: string): ApssiKtaDetails {
  return {
    name: profile.full_name,
    number: profile.kta_number,
    chapter,
    license: profile.license_level?.replaceAll("_", " ") ?? null,
    status: profile.registration_status,
    sample: false,
  };
}

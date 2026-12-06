import { disciplineSupabase as supabase } from "@/integrations/supabase/discipline.types";
import { supabase as appSupabase } from "@/integrations/supabase/client";
import {
  buildCoachLicenseSubmission,
  VERIFIED_COACH_LICENSE_STATUS,
  type CoachLicenseSubmissionInput,
} from "@/lib/coach-lifecycle";

export const southSulawesiApssiChapters = [
  {
    code: "APSSI-PROV-73",
    name: "APSSI Provinsi Sulawesi Selatan",
    level: "provinsi",
    parentCode: null,
    cityRegency: "Sulawesi Selatan",
  },
  {
    code: "APSSI-KAB-7371",
    name: "APSSI Kota Makassar",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Kota Makassar",
  },
  {
    code: "APSSI-KAB-7306",
    name: "APSSI Kab. Gowa",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Gowa",
  },
  {
    code: "APSSI-KAB-7309",
    name: "APSSI Kab. Maros",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Maros",
  },
  {
    code: "APSSI-KAB-7310",
    name: "APSSI Kab. Pangkajene dan Kepulauan",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Pangkajene dan Kepulauan",
  },
  {
    code: "APSSI-KAB-7311",
    name: "APSSI Kab. Barru",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Barru",
  },
  {
    code: "APSSI-KAB-7308",
    name: "APSSI Kab. Bone",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Bone",
  },
  {
    code: "APSSI-KAB-7312",
    name: "APSSI Kab. Soppeng",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Soppeng",
  },
  {
    code: "APSSI-KAB-7313",
    name: "APSSI Kab. Wajo",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Wajo",
  },
  {
    code: "APSSI-KAB-7302",
    name: "APSSI Kab. Bulukumba",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Bulukumba",
  },
  {
    code: "APSSI-KAB-7303",
    name: "APSSI Kab. Bantaeng",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Bantaeng",
  },
  {
    code: "APSSI-KAB-7304",
    name: "APSSI Kab. Jeneponto",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Jeneponto",
  },
  {
    code: "APSSI-KAB-7305",
    name: "APSSI Kab. Takalar",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Takalar",
  },
  {
    code: "APSSI-KAB-7307",
    name: "APSSI Kab. Sinjai",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Sinjai",
  },
  {
    code: "APSSI-KAB-7301",
    name: "APSSI Kab. Kepulauan Selayar",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Kepulauan Selayar",
  },
  {
    code: "APSSI-KAB-7372",
    name: "APSSI Kota Parepare",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Kota Parepare",
  },
  {
    code: "APSSI-KAB-7315",
    name: "APSSI Kab. Pinrang",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Pinrang",
  },
  {
    code: "APSSI-KAB-7314",
    name: "APSSI Kab. Sidenreng Rappang",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Sidenreng Rappang",
  },
  {
    code: "APSSI-KAB-7316",
    name: "APSSI Kab. Enrekang",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Enrekang",
  },
  {
    code: "APSSI-KAB-7317",
    name: "APSSI Kab. Luwu",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Luwu",
  },
  {
    code: "APSSI-KAB-7322",
    name: "APSSI Kab. Luwu Utara",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Luwu Utara",
  },
  {
    code: "APSSI-KAB-7324",
    name: "APSSI Kab. Luwu Timur",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Luwu Timur",
  },
  {
    code: "APSSI-KAB-7373",
    name: "APSSI Kota Palopo",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Kota Palopo",
  },
  {
    code: "APSSI-KAB-7318",
    name: "APSSI Kab. Tana Toraja",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Tana Toraja",
  },
  {
    code: "APSSI-KAB-7326",
    name: "APSSI Kab. Toraja Utara",
    level: "kab_kota",
    parentCode: "APSSI-PROV-73",
    cityRegency: "Toraja Utara",
  },
] as const;

export type ApssiChapterLevel = "pusat" | "provinsi" | "kab_kota" | "korwil" | "komisariat";

export type ApssiOfficial = {
  id: string;
  user_id: string;
  chapter_id: string;
  position: string;
  sk_number: string;
  sk_document_url?: string | null;
  tenure_start: string;
  tenure_end: string;
  status: "active" | "demisioner" | "revoked";
  official_name?: string;
  chapter?: { id: string; name: string; level: string; city_regency: string };
};

export const apssiOfficialPositions = [
  "ketua",
  "wakil_ketua",
  "sekretaris",
  "bendahara",
  "komisi_diklat",
  "komisi_organisasi",
  "komisi_disiplin",
  "staf_admin",
] as const;

export type UpsertOfficialInput = {
  chapterId: string;
  userId: string;
  position: (typeof apssiOfficialPositions)[number];
  skNumber: string;
  tenureStart: string;
  tenureEnd: string;
  status?: "active" | "demisioner" | "revoked";
  skDocumentUrl?: string | undefined;
};

export function assertUpsertOfficialInput(input: UpsertOfficialInput) {
  if (!apssiOfficialPositions.includes(input.position)) {
    throw new Error("Posisi jabatan tidak valid.");
  }
  if (!input.skNumber.trim()) throw new Error("Nomor SK wajib diisi.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.tenureStart) || !/^\d{4}-\d{2}-\d{2}$/.test(input.tenureEnd)) {
    throw new Error("Tanggal masa bakti tidak valid.");
  }
  if (input.tenureEnd < input.tenureStart) {
    throw new Error("Tanggal berakhir masa bakti harus setelah tanggal mulai.");
  }
  if (input.status && !["active", "demisioner", "revoked"].includes(input.status)) {
    throw new Error("Status kepengurusan tidak valid.");
  }
}

export async function upsertApssiOfficial(input: UpsertOfficialInput) {
  assertUpsertOfficialInput(input);
  const { data, error } = await (supabase as any).rpc("upsert_apssi_official", {
    p_chapter_id: input.chapterId,
    p_user_id: input.userId,
    p_position: input.position,
    p_sk_number: input.skNumber.trim(),
    p_tenure_start: input.tenureStart,
    p_tenure_end: input.tenureEnd,
    p_status: input.status ?? "active",
    p_sk_document_url: input.skDocumentUrl?.trim() || null,
  });
  if (error) throw error;
  return data as ApssiOfficial;
}

export async function issueApssiEventCertificates(eventId: string): Promise<number> {
  if (!eventId.trim()) throw new Error("Event wajib dipilih.");
  const { data, error } = await (supabase as any).rpc("issue_event_certificates", {
    p_event_id: eventId,
  });
  if (error) throw error;
  const issuedCount = Number((data as { issued_count?: unknown } | null)?.issued_count);
  if (!Number.isInteger(issuedCount) || issuedCount < 0) {
    throw new Error("Respons penerbitan sertifikat tidak valid.");
  }
  return issuedCount;
}

export type OfficialCandidate = { user_id: string; display_name: string };

export async function searchOfficialCandidates(query: string, chapterId: string): Promise<OfficialCandidate[]> {
  if (query.trim().length < 2) return [];
  if (!chapterId.trim()) throw new Error("Wilayah pengurus belum dipilih.");
  const { data, error } = await (supabase as any).rpc("search_apssi_official_candidates", {
    p_chapter_id: chapterId,
    p_query: query.trim(),
  });
  if (error) throw error;
  return (data ?? []) as OfficialCandidate[];
}

export type ApssiOfficerContext = {
  chapter_id: string | null;
  chapter_name: string | null;
  chapter_level: string | null;
  position: string | null;
  sk_number: string | null;
  is_admin: boolean;
};

export async function fetchCurrentOfficerContext(): Promise<ApssiOfficerContext | null> {
  const { data, error } = await supabase.rpc("get_current_apssi_officer_context");
  if (error) throw error;
  return (data as ApssiOfficerContext | null) ?? null;
}

export async function fetchChapterOfficials(chapterId: string): Promise<ApssiOfficial[]> {
  const [{ data: officials, error }, chapters] = await Promise.all([
    supabase
      .from("apssi_officials")
      .select("id, user_id, chapter_id, position, sk_number, sk_document_url, tenure_start, tenure_end, status")
      .eq("chapter_id", chapterId)
      .in("status", ["active", "demisioner"])
      .order("tenure_start", { ascending: false }),
    fetchApssiChapters(),
  ]);
  if (error) throw error;
  const userIds = [...new Set((officials ?? []).map((official) => official.user_id))];
  const { data: users, error: usersError } = userIds.length
    ? await appSupabase.from("profiles").select("id, display_name").in("id", userIds)
    : { data: [], error: null };
  if (usersError) throw usersError;
  return (officials ?? []).map((official) => {
    const chapter = chapters.find((item) => item.id === official.chapter_id);
    const user = users?.find((profile) => profile.id === official.user_id);
    return {
      ...official,
      status: official.status as ApssiOfficial["status"],
      ...(user?.display_name ? { official_name: user.display_name } : {}),
      ...(chapter
        ? { chapter: { id: chapter.id, name: chapter.name, level: chapter.level, city_regency: chapter.city_regency } }
        : {}),
    };
  });
}

export async function fetchApssiChapters(level?: ApssiChapterLevel) {
  let query = supabase
    .from("apssi_chapters")
    .select("id, code, name, level, parent_id, city_regency, province, created_at")
    .order("level")
    .order("city_regency");
  if (level) query = query.eq("level", level);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export type CoachApssiProfile = {
  id: string;
  coach_user_id: string;
  chapter_id: string;
  kta_number: string | null;
  full_name: string;
  registration_status: string;
  verification_token?: string | null;
  issued_at?: string | null;
  valid_until?: string | null;
  rejection_reason?: string | null;
  nik?: string | null;
  birth_date?: string | null;
  birth_place?: string | null;
  gender?: string | null;
  photo_url?: string | null;
  id_card_url?: string | null;
  license_doc_url?: string | null;
  phone_contact?: string | null;
  dpc_reviewed_by?: string | null;
  dpc_reviewed_at?: string | null;
  dpc_verified_at?: string | null;
  dpc_verified_by?: string | null;
  dpc_notes?: string | null;
  created_at?: string;
  license_level: string | null;
  license_number?: string | null;
  license_year?: number | null;
  license_status: string | null;
};

export type CoachExperience = {
  id: string;
  coach_user_id: string;
  organization_name: string;
  role_title: string;
  age_group: string | null;
  start_year: number;
  end_year: number | null;
  is_current: boolean;
  achievements: string | null;
  created_at: string;
};

export type CoachAchievement = {
  id: string;
  coach_user_id: string;
  title: string;
  year: number;
  description: string | null;
  created_at: string;
};

export type CoachFullProfile = CoachApssiProfile & {
  headline: string;
  bio: string;
  domicile: string;
  phone_contact: string;
  specializations: string[];
  target_age_groups: string[];
  cv_slug: string | null;
  experiences: CoachExperience[];
  achievements: CoachAchievement[];
  verified_licenses: {
    license_level: string;
    license_number: string;
    expiry_date: string | null;
  }[];
};

export type PublicCoachCV = Pick<
  CoachFullProfile,
  | "full_name"
  | "kta_number"
  | "headline"
  | "bio"
  | "domicile"
  | "specializations"
  | "target_age_groups"
  | "experiences"
  | "achievements"
> & { license_level: string | null };

export function validateCoachCvCompleteness(input: {
  headline?: string | null;
  bio?: string | null;
  domicile?: string | null;
  specializations?: string[] | null;
  targetAgeGroups?: string[] | null;
  experienceCount?: number;
  hasVerifiedLicense?: boolean;
}) {
  const checks = [
    ["headline", Boolean(input.headline?.trim())],
    ["bio", Boolean(input.bio?.trim())],
    ["domicile", Boolean(input.domicile?.trim())],
    ["specializations", Boolean(input.specializations?.length)],
    ["target_age_groups", Boolean(input.targetAgeGroups?.length)],
    ["experience", Boolean(input.experienceCount)],
    ["verified_license", Boolean(input.hasVerifiedLicense)],
  ] as const;
  const missing = checks.filter(([, complete]) => !complete).map(([field]) => field);
  return {
    complete: missing.length === 0,
    percentage: Math.round(((checks.length - missing.length) / checks.length) * 100),
    missing,
  };
}

export async function fetchCoachFullCV(coachUserId: string): Promise<CoachFullProfile | null> {
  const db = appSupabase as any;
  const [profileResult, experienceResult, achievementResult, licenseResult] = await Promise.all([
    db.from("coach_apssi_profiles")
      .select("id, coach_user_id, chapter_id, kta_number, full_name, registration_status, verification_token, issued_at, valid_until, rejection_reason, created_at, headline, bio, domicile, phone_contact, specializations, target_age_groups, cv_slug")
      .eq("coach_user_id", coachUserId)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    db.from("coach_experiences")
      .select("id, coach_user_id, organization_name, role_title, age_group, start_year, end_year, is_current, achievements, created_at")
      .eq("coach_user_id", coachUserId)
      .order("start_year", { ascending: false }),
    db.from("coach_achievements")
      .select("id, coach_user_id, title, year, description, created_at")
      .eq("coach_user_id", coachUserId)
      .order("year", { ascending: false }),
    db.from("coach_licenses")
      .select("license_level, license_number, expiry_date")
      .eq("coach_user_id", coachUserId)
      .eq("status", "verified")
      .order("verified_at", { ascending: false, nullsFirst: false }),
  ]);
  for (const result of [profileResult, experienceResult, achievementResult, licenseResult]) {
    if (result.error) throw result.error;
  }
  if (!profileResult.data) return null;
  const today = new Date().toISOString().slice(0, 10);
  return {
    ...profileResult.data,
    specializations: profileResult.data.specializations ?? [],
    target_age_groups: profileResult.data.target_age_groups ?? [],
    experiences: experienceResult.data ?? [],
    achievements: achievementResult.data ?? [],
    verified_licenses: (licenseResult.data ?? []).filter(
      (license: CoachFullProfile["verified_licenses"][number]) => !license.expiry_date || license.expiry_date >= today,
    ),
  } as CoachFullProfile;
}

export async function fetchPublicCoachCV(ktaToken: string): Promise<PublicCoachCV | null> {
  const { data, error } = await (appSupabase as any).rpc("get_public_coach_cv", {
    p_kta_token: ktaToken,
  });
  if (error) throw error;
  return (data as PublicCoachCV | null) ?? null;
}

export async function updateCoachBioAndSpecializations(
  coachUserId: string,
  input: Pick<CoachFullProfile, "headline" | "bio" | "domicile" | "phone_contact" | "specializations" | "target_age_groups">,
) {
  const { data, error } = await (appSupabase as any)
    .from("coach_apssi_profiles")
    .update(input)
    .eq("coach_user_id", coachUserId)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Profil KTA tidak ditemukan atau tidak dapat diperbarui.");
}

export type CoachExperienceInput = Omit<CoachExperience, "id" | "coach_user_id" | "created_at"> & {
  id?: string;
};

export async function upsertCoachExperience(coachUserId: string, input: CoachExperienceInput) {
  const { data, error } = await (appSupabase as any)
    .from("coach_experiences")
    .upsert({ ...input, coach_user_id: coachUserId }, { onConflict: "id" })
    .select("id, coach_user_id, organization_name, role_title, age_group, start_year, end_year, is_current, achievements, created_at")
    .single();
  if (error) throw error;
  return data as CoachExperience;
}

export async function deleteCoachExperience(coachUserId: string, experienceId: string) {
  const { error } = await (appSupabase as any)
    .from("coach_experiences")
    .delete()
    .eq("id", experienceId)
    .eq("coach_user_id", coachUserId);
  if (error) throw error;
}

export async function upsertCoachAchievement(
  coachUserId: string,
  input: Omit<CoachAchievement, "id" | "coach_user_id" | "created_at"> & { id?: string },
) {
  const { data, error } = await (appSupabase as any)
    .from("coach_achievements")
    .upsert({ ...input, coach_user_id: coachUserId }, { onConflict: "id" })
    .select("id, coach_user_id, title, year, description, created_at")
    .single();
  if (error) throw error;
  return data as CoachAchievement;
}

export type CoachDirectoryFilters = {
  chapterId?: string;
  licenseLevel?: string;
  query?: string;
};

export function filterApssiChapters<T extends { level: string }>(
  chapters: readonly T[],
  level: ApssiChapterLevel,
) {
  return chapters.filter((chapter) => chapter.level === level);
}

export function filterCoachApssiProfiles<T extends CoachApssiProfile>(
  profiles: T[],
  filters: CoachDirectoryFilters,
) {
  const query = filters.query?.trim().toLocaleLowerCase("id-ID");
  return profiles.filter((profile) => {
    if (filters.chapterId && profile.chapter_id !== filters.chapterId) return false;
    if (filters.licenseLevel && profile.license_level !== filters.licenseLevel) return false;
    if (
      query &&
      !profile.full_name.toLocaleLowerCase("id-ID").includes(query) &&
      !(profile.kta_number ?? "").toLocaleLowerCase("id-ID").includes(query)
    ) {
      return false;
    }
    return true;
  });
}

export type CoachKtaApplicationInput = {
  chapterId: string;
  fullName: string;
  nik: string;
  birthDate: string;
  birthPlace: string;
  gender: "male" | "female";
  photoUrl: string;
  idCardUrl: string;
  phoneContact: string;
  licenseDocUrl?: string | null;
  licenseLevel?: CoachLicenseSubmissionInput["licenseLevel"] | null;
  licenseNumber?: string | null;
  issuedYear?: number | null;
  expiryDate?: string | null;
};

export async function submitCoachKtaApplication(input: CoachKtaApplicationInput) {
  const { data, error } = await supabase.rpc("submit_coach_kta_application", {
    _chapter_id: input.chapterId,
    _full_name: input.fullName,
    _nik: input.nik,
    _birth_date: input.birthDate,
    _birth_place: input.birthPlace,
    _gender: input.gender,
    _photo_url: input.photoUrl,
    _id_card_url: input.idCardUrl,
    _phone_contact: input.phoneContact,
    ...(input.licenseDocUrl != null ? { _license_doc_url: input.licenseDocUrl } : {}),
    ...(input.licenseLevel != null ? { _license_level: input.licenseLevel } : {}),
    ...(input.licenseNumber != null ? { _license_number: input.licenseNumber } : {}),
    ...(input.issuedYear != null ? { _issued_year: input.issuedYear } : {}),
    ...(input.expiryDate != null ? { _expiry_date: input.expiryDate } : {}),
  });
  if (error) throw error;
  return data as unknown as { success: boolean; profile_id: string };
}

export type CoachKtaReviewAction = "verify_dpc" | "approve_dpd" | "approved" | "rejected";

export async function reviewCoachKtaApplication(
  profileId: string,
  action: CoachKtaReviewAction,
  reason?: string,
  notes?: string,
) {
  // The RPC accepts SQL NULL for missing reason/notes; generated types only allow omission.
  const args = {
    _profile_id: profileId,
    _action: action,
    _rejection_reason: reason ?? null,
    _notes: notes ?? null,
  } as unknown as { _profile_id: string; _action: string };
  const { data, error } = await supabase.rpc("review_coach_kta_application", args);
  if (error) throw error;
  return data as unknown as Record<string, unknown>;
}

export async function reviewCoachKtaTiered(
  profileId: string,
  stage: "dpc" | "dpd",
  decision: "recommend" | "reject" | "approve",
  notes?: string,
) {
  const action: CoachKtaReviewAction = decision === "recommend"
    ? "verify_dpc"
    : decision === "approve"
      ? "approve_dpd"
      : "rejected";
  return reviewCoachKtaApplication(
    profileId,
    action,
    decision === "reject" ? notes : undefined,
    decision === "reject" ? undefined : notes,
  );
}

export async function verifyCoachKtaByToken(token: string) {
  const { data, error } = await supabase.rpc("verify_coach_kta", { _token: token });
  if (error) throw error;
  return data as unknown as import("@/lib/apssi-kta").CoachKtaVerificationResult;
}

export async function fetchPendingKtaApplications(): Promise<CoachApssiProfile[]> {
  const { data, error } = await supabase
    .from("coach_apssi_profiles")
    .select("id, coach_user_id, chapter_id, kta_number, full_name, registration_status, verification_token, issued_at, valid_until, rejection_reason, nik, birth_date, birth_place, gender, photo_url, id_card_url, license_doc_url, phone_contact, license_level, license_number, license_year, dpc_reviewed_by, dpc_reviewed_at, dpc_verified_at, dpc_verified_by, dpc_notes, created_at")
    .in("registration_status", ["pending", "pending_dpc", "verified_dpc", "rejected", "registered"])
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data as unknown as CoachApssiProfile[];
}

export async function fetchOwnCoachKtaApplication(coachUserId: string): Promise<CoachApssiProfile | null> {
  const { data, error } = await supabase
    .from("coach_apssi_profiles")
    .select("id, coach_user_id, chapter_id, kta_number, full_name, registration_status, verification_token, issued_at, valid_until, rejection_reason, nik, birth_date, birth_place, gender, photo_url, id_card_url, license_doc_url, phone_contact, license_level, license_number, license_year, dpc_verified_at, dpc_notes, created_at")
    .eq("coach_user_id", coachUserId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data as unknown as CoachApssiProfile | null;
}

export async function fetchCoachApssiProfiles(): Promise<CoachApssiProfile[]> {
  const { data: profiles, error } = await supabase
    .from("coach_apssi_profiles")
    .select("id, coach_user_id, chapter_id, kta_number, full_name, registration_status, verification_token, issued_at, valid_until, rejection_reason, created_at")
    .order("full_name");
  if (error) throw error;
  if (profiles.length === 0) return [];

  const coachIds = [...new Set(profiles.map((profile) => profile.coach_user_id))];
  const { data: licenses, error: licenseError } = await supabase
    .from("coach_licenses")
    .select("coach_user_id, license_level, status, created_at")
    .in("coach_user_id", coachIds)
    .eq("status", VERIFIED_COACH_LICENSE_STATUS)
    .order("created_at", { ascending: false });
  if (licenseError) throw licenseError;

  const latestLicenseByCoach = new Map<string, (typeof licenses)[number]>();
  for (const license of licenses) {
    if (!latestLicenseByCoach.has(license.coach_user_id)) {
      latestLicenseByCoach.set(license.coach_user_id, license);
    }
  }

  return profiles.map((profile) => {
    const license = latestLicenseByCoach.get(profile.coach_user_id);
    return {
      ...profile,
      license_level: license?.license_level ?? null,
      license_status: license ? VERIFIED_COACH_LICENSE_STATUS : null,
    };
  });
}

export async function uploadCoachDocument(
  coachUserId: string,
  category: "photo" | "identity" | "license",
  file: File,
) {
  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
  if (!allowedTypes.includes(file.type) || file.size > 10 * 1024 * 1024) {
    throw new Error("Gunakan JPG, PNG, WebP, atau PDF maksimal 10 MB.");
  }
  if (category === "photo" && file.type === "application/pdf") {
    throw new Error("Pas foto harus berupa JPG, PNG, atau WebP.");
  }

  const extension = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "file";
  const path = `${coachUserId}/${category}/${crypto.randomUUID()}.${extension}`;
  const { error } = await appSupabase.storage.from("coach-documents").upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (error) throw error;
  return path;
}

export async function submitCoachLicense(input: CoachLicenseSubmissionInput) {
  const submission = buildCoachLicenseSubmission(input);
  const { error } = await supabase.from("coach_licenses").insert(submission);
  if (error) throw error;
}

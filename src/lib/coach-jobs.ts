import { supabase } from "@/integrations/supabase/client";
import { disciplineSupabase } from "@/integrations/supabase/discipline.types";

export type JobPosting = {
  id: string;
  club_id: string;
  title: string;
  employment_type: "full_time" | "part_time" | "contract" | "freelance";
  age_groups: string[];
  min_license: string;
  preferred_chapter_id: string | null;
  preferred_chapter_name?: string | null;
  location_details: string;
  salary_range: string | null;
  description: string;
  requirements: string | null;
  deadline: string;
  status: "open" | "closed" | "draft";
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type JobApplication = {
  id: string;
  job_id: string;
  coach_user_id: string;
  kta_profile_id: string | null;
  applied_license_level: string;
  cover_letter: string;
  portfolio_summary: string | null;
  status: "submitted" | "shortlisted" | "interview" | "accepted" | "rejected" | "withdrawn";
  review_notes: string | null;
  created_at: string;
  updated_at: string;
};

export type JobFilter = {
  query?: string | undefined;
  employmentType?: JobPosting["employment_type"] | undefined;
  ageGroup?: string | undefined;
  chapterId?: string | undefined;
  minLicense?: string | undefined;
};

const licenseRank: Record<string, number> = {
  GRASSROOTS: 0,
  PSSI_D: 1,
  AFC_C: 2,
  AFC_B: 3,
  AFC_A: 4,
  AFC_PRO: 5,
};

export function filterCoachJobPostings(postings: JobPosting[], filter: JobFilter = {}) {
  const query = filter.query?.trim().toLocaleLowerCase("id-ID");
  const minimumRank = filter.minLicense ? licenseRank[filter.minLicense] : undefined;
  return postings.filter((posting) => {
    if (filter.employmentType && posting.employment_type !== filter.employmentType) return false;
    if (filter.chapterId && posting.preferred_chapter_id !== filter.chapterId) return false;
    if (minimumRank !== undefined && (licenseRank[posting.min_license] ?? -1) < minimumRank) return false;
    return !query || [posting.title, posting.location_details, posting.description]
      .some((value) => value.toLocaleLowerCase("id-ID").includes(query));
  });
}

export function buildCoachApplicationSnapshot(input: {
  ktaNumber: string | null;
  headline: string;
  bio: string;
  domicile: string;
  specializations: string[];
  targetAgeGroups: string[];
  verifiedLicenses: { license_level: string; license_number: string; expiry_date: string | null }[];
  experiences: {
    organization_name: string;
    role_title: string;
    age_group: string | null;
    start_year: number;
    end_year: number | null;
  }[];
  achievements: { title: string; year: number; description: string | null }[];
}) {
  return JSON.stringify({
    kta_number: input.ktaNumber,
    headline: input.headline,
    bio: input.bio,
    domicile: input.domicile,
    specializations: input.specializations,
    target_age_groups: input.targetAgeGroups,
    verified_licenses: input.verifiedLicenses,
    experiences: input.experiences,
    achievements: input.achievements,
  });
}

export type ApplicationWithCoachDetail = JobApplication & {
  coach_name: string;
  kta_number: string | null;
  chapter_name: string | null;
  chapter_id: string | null;
  is_sanctioned: boolean;
};

export type CoachJobEligibility = {
  eligible: boolean;
  reason?: string | undefined;
  ktaNumber?: string | undefined;
  licenseLevel?: string;
};

export function evaluateCoachJobEligibility(input: {
  ktaRegistered?: boolean;
  ktaValidUntil?: string | null | undefined;
  ktaNumber?: string | null | undefined;
  licenseLevel?: string | null | undefined;
  isSanctioned?: boolean;
  now?: Date;
}): CoachJobEligibility {
  if (!input.ktaRegistered) {
    return { eligible: false, reason: "Wajib KTA APSSI Aktif" };
  }
  if (input.ktaValidUntil && new Date(input.ktaValidUntil).getTime() < (input.now ?? new Date()).getTime()) {
    return { eligible: false, reason: "Wajib KTA APSSI Aktif" };
  }
  if (input.isSanctioned) {
    return { eligible: false, reason: "Anda sedang dalam masa sanksi Komdis APSSI" };
  }
  if (!input.licenseLevel) {
    return { eligible: false, reason: "Lisensi kepelatihan belum tercatat" };
  }
  return {
    eligible: true,
    ktaNumber: input.ktaNumber ?? undefined,
    licenseLevel: input.licenseLevel,
  };
}

export function evaluateCoachJobApplicationSubmission(input: {
  jobStatus: "open" | "closed" | "draft";
  deadline: string;
  eligibility: CoachJobEligibility;
  now?: Date;
}): { eligible: boolean; reason?: string | undefined } {
  if (input.jobStatus !== "open") {
    return { eligible: false, reason: "Lowongan sudah ditutup" };
  }
  const deadline = new Date(`${input.deadline}T23:59:59.999Z`);
  if (deadline.getTime() < (input.now ?? new Date()).getTime()) {
    return { eligible: false, reason: "Lowongan sudah kedaluwarsa" };
  }
  if (!input.eligibility.eligible) {
    return { eligible: false, reason: input.eligibility.reason };
  }
  return { eligible: true };
}

export function isValidCoachJobRecruitmentStatus(status: string): status is "shortlisted" | "interview" | "accepted" | "rejected" {
  return ["shortlisted", "interview", "accepted", "rejected"].includes(status);
}

export async function fetchActiveJobPostings(filter?: JobFilter): Promise<JobPosting[]> {
  let query = (disciplineSupabase as any)
    .from("coach_job_postings")
    .select("*, chapter:apssi_chapters(name, city_regency)")
    .eq("status", "open")
    .gte("deadline", new Date().toISOString().slice(0, 10))
    .order("deadline", { ascending: true });

  if (filter?.employmentType) query = query.eq("employment_type", filter.employmentType);
  if (filter?.chapterId) query = query.eq("preferred_chapter_id", filter.chapterId);
  if (filter?.ageGroup) query = query.contains("age_groups", [filter.ageGroup]);

  const { data, error } = await query;
  if (error) throw error;

  const postings = (data ?? []).map((posting: any) => ({
    ...posting,
    preferred_chapter_name: posting.chapter?.city_regency ?? posting.chapter?.name ?? null,
  })) as JobPosting[];
  return filterCoachJobPostings(postings, filter);
}

export async function fetchClubJobPostings(clubId: string): Promise<JobPosting[]> {
  const { data, error } = await disciplineSupabase
    .from("coach_job_postings")
    .select("*")
    .eq("club_id", clubId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as JobPosting[];
}

export async function createClubJobPosting(clubId: string, values: Omit<JobPosting, "id" | "club_id" | "created_by" | "created_at" | "updated_at">) {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!userData.user) throw new Error("Autentikasi diperlukan");

  const { data, error } = await disciplineSupabase
    .from("coach_job_postings")
    .insert({
      ...(({ preferred_chapter_name: _omit, ...rest }) => rest)(values),
      club_id: clubId,
      created_by: userData.user.id,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as unknown as JobPosting;
}

export async function closeClubJobPosting(postingId: string) {
  const { data, error } = await disciplineSupabase
    .from("coach_job_postings")
    .update({ status: "closed", updated_at: new Date().toISOString() })
    .eq("id", postingId)
    .select("*")
    .single();
  if (error) throw error;
  return data as unknown as JobPosting;
}

export async function fetchCoachMyApplications(): Promise<ApplicationWithCoachDetail[]> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!userData.user) return [];

  const { data, error } = await disciplineSupabase
    .from("coach_job_applications")
    .select("*")
    .eq("coach_user_id", userData.user.id)
    .order("created_at", { ascending: false });
  if (error) throw error;

  const applications = (data ?? []) as unknown as JobApplication[];
  const profileIds = [...new Set(applications.map((application) => application.kta_profile_id).filter(Boolean))] as string[];
  const [profiles, sanctions] = await Promise.all([
    profileIds.length
      ? disciplineSupabase.from("coach_apssi_profiles").select("id, full_name, kta_number, chapter_id").in("id", profileIds)
      : Promise.resolve({ data: [], error: null }),
    disciplineSupabase
      .from("disciplinary_sanctions")
      .select("target_id, status, start_date, end_date")
      .eq("target_type", "coach")
      .eq("target_id", userData.user.id)
      .eq("status", "active"),
  ]);
  if (profiles.error) throw profiles.error;
  if (sanctions.error) throw sanctions.error;

  const profileById = new Map((profiles.data ?? []).map((profile) => [profile.id, profile]));
  const isSanctioned = (sanctions.data ?? []).some((sanction) => {
    const end = sanction.end_date ? new Date(sanction.end_date).getTime() : null;
    return sanction.status === "active" && (!end || end >= Date.now());
  });

  return applications.map((application) => {
    const profile = application.kta_profile_id ? profileById.get(application.kta_profile_id) : undefined;
    return {
      ...application,
      coach_name: profile?.full_name ?? "Pelatih",
      kta_number: profile?.kta_number ?? null,
      chapter_name: null,
      chapter_id: profile?.chapter_id ?? null,
      is_sanctioned: isSanctioned,
    };
  });
}

export async function fetchJobApplications(jobId: string): Promise<ApplicationWithCoachDetail[]> {
  const { data, error } = await disciplineSupabase
    .from("coach_job_applications")
    .select("*")
    .eq("job_id", jobId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  const applications = (data ?? []) as unknown as JobApplication[];

  const profileIds = [...new Set(applications.map((application) => application.kta_profile_id).filter(Boolean))] as string[];
  const coachIds = [...new Set(applications.map((application) => application.coach_user_id))];
  const [profiles, chapters, sanctions] = await Promise.all([
    profileIds.length
      ? disciplineSupabase.from("coach_apssi_profiles").select("id, full_name, kta_number, chapter_id").in("id", profileIds)
      : Promise.resolve({ data: [], error: null }),
    disciplineSupabase.from("apssi_chapters").select("id, name"),
    coachIds.length
      ? disciplineSupabase.from("disciplinary_sanctions").select("target_id, status, start_date, end_date").eq("target_type", "coach").in("target_id", coachIds).eq("status", "active")
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (profiles.error) throw profiles.error;
  if (chapters.error) throw chapters.error;
  if (sanctions.error) throw sanctions.error;

  const profileById = new Map((profiles.data ?? []).map((profile) => [profile.id, profile]));
  const chapterById = new Map((chapters.data ?? []).map((chapter) => [chapter.id, chapter.name]));
  const sanctionedIds = new Set((sanctions.data ?? []).filter((sanction) =>
    !sanction.end_date || new Date(sanction.end_date).getTime() >= Date.now()
  ).map((sanction) => sanction.target_id));

  return applications.map((application) => {
    const profile = application.kta_profile_id ? profileById.get(application.kta_profile_id) : undefined;
    return {
      ...application,
      coach_name: profile?.full_name ?? "Pelatih",
      kta_number: profile?.kta_number ?? null,
      chapter_name: profile?.chapter_id ? chapterById.get(profile.chapter_id) ?? null : null,
      chapter_id: profile?.chapter_id ?? null,
      is_sanctioned: sanctionedIds.has(application.coach_user_id),
    };
  });
}

export async function applyCoachJob(jobId: string, coverLetter: string, portfolioSummary?: string) {
  const { data, error } = await disciplineSupabase.rpc("apply_coach_job", {
    _job_id: jobId,
    _cover_letter: coverLetter,
    ...(portfolioSummary?.trim() ? { _portfolio_summary: portfolioSummary.trim() } : {}),
  });
  if (error) throw error;
  return data as unknown as { success: boolean; application_id: string };
}

export async function reviewCoachJobApplication(applicationId: string, newStatus: "shortlisted" | "interview" | "accepted" | "rejected", reviewNotes?: string) {
  const { data, error } = await disciplineSupabase.rpc("review_coach_job_application", {
    _application_id: applicationId,
    _new_status: newStatus,
    ...(reviewNotes === undefined ? {} : { _review_notes: reviewNotes }),
  });
  if (error) throw error;
  return data as unknown as Record<string, unknown>;
}

export async function checkCoachJobEligibility(): Promise<CoachJobEligibility> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!userData.user) return { eligible: false, reason: "Wajib KTA APSSI Aktif" };

  const [profileResult, licenseResult, sanctionResult] = await Promise.all([
    disciplineSupabase
      .from("coach_apssi_profiles")
      .select("id, kta_number, registration_status, valid_until")
      .eq("coach_user_id", userData.user.id)
      .maybeSingle(),
    disciplineSupabase
      .from("coach_licenses")
      .select("license_level, status, created_at")
      .eq("coach_user_id", userData.user.id)
      .order("created_at", { ascending: false })
      .limit(1),
    disciplineSupabase
      .from("disciplinary_sanctions")
      .select("id, status, start_date, end_date")
      .eq("target_type", "coach")
      .eq("target_id", userData.user.id)
      .eq("status", "active"),
  ]);
  if (profileResult.error) throw profileResult.error;
  if (licenseResult.error) throw licenseResult.error;
  if (sanctionResult.error) throw sanctionResult.error;

  const profile = profileResult.data;
  const license = licenseResult.data?.[0];
  const isSanctioned = (sanctionResult.data ?? []).some((sanction) =>
    sanction.start_date <= new Date().toISOString().slice(0, 10)
    && (!sanction.end_date || sanction.end_date >= new Date().toISOString().slice(0, 10)),
  );

  return evaluateCoachJobEligibility({
    ktaRegistered: profile?.registration_status === "registered",
    ktaValidUntil: profile?.valid_until,
    ktaNumber: profile?.kta_number,
    licenseLevel: license?.license_level ?? null,
    isSanctioned,
  });
}

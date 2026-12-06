import { supabase } from "@/integrations/supabase/client";

export const clubLegalStatuses = ["unverified", "pending", "verified", "rejected"] as const;
export const coachLicenseStatuses = ["pending", "verified", "rejected"] as const;
export const refereeLicenseStatuses = ["pending", "verified", "rejected"] as const;

export type ClubLegalStatus = (typeof clubLegalStatuses)[number];
export type CoachLicenseStatus = (typeof coachLicenseStatuses)[number];
export type RefereeLicenseStatus = (typeof refereeLicenseStatuses)[number];
export type RefereeAssignmentAuthority = "association" | "delegated_organizer";

export type DelegatedMatch = {
  match_id: string;
  tournament_id: string;
  tournament_name: string;
  category_code: string;
  home_team_name: string;
  away_team_name: string;
  match_date: string;
  kickoff_time: string;
  venue: string;
  referee_id: string | null;
  referee_name: string | null;
  referee_license_level: string | null;
  status: string;
};

export const ASSOCIATION_AUDIT_QUERY_KEY = ["association-audit-logs"] as const;

export type AssociationAuditLog = {
  id: string;
  actor_user_id: string;
  actor_name?: string | null;
  action_type: string;
  target_type: string;
  target_id: string;
  target_name: string;
  notes: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type AssociationAuditFilter = "all" | "club" | "license" | "sanction" | "referee" | "payment";

export type EligibleReferee = {
  referee_user_id: string;
  referee_name: string;
  referee_id_code: string;
  license_level: string;
  region: string;
  expiry_date: string | null;
};

export function isClubLegalStatus(status: string): status is ClubLegalStatus {
  return clubLegalStatuses.includes(status as ClubLegalStatus);
}

export function isCoachLicenseStatus(status: string): status is CoachLicenseStatus {
  return coachLicenseStatuses.includes(status as CoachLicenseStatus);
}

export function isRefereeLicenseStatus(status: string): status is RefereeLicenseStatus {
  return refereeLicenseStatuses.includes(status as RefereeLicenseStatus);
}

export function assertSanctionNumber(sanctionNumber: string) {
  if (!sanctionNumber.trim()) throw new Error("Nomor SK perizinan wajib diisi.");
}

export function assertRejectionReason(reason: string) {
  if (!reason.trim()) throw new Error("Alasan penolakan wajib diisi.");
}

export function isRefereeIdCodeValid(code: string) {
  return /^[A-Z0-9]+(?:-[A-Z0-9]+){1,4}$/.test(code.trim());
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
    (supabase as any).rpc("get_club_verification_queue"),
    supabase
      .from("coach_licenses")
      .select("id, coach_user_id, coach_name, club_id, license_level, license_number, issued_year, expiry_date, status, created_at, clubs(name, city)")
      .eq("status", "pending")
      .order("created_at"),
  ]);

  if (clubs.error) throw clubs.error;
  if (licenses.error) throw licenses.error;
  return { clubs: (clubs.data ?? []) as Array<{ id: string; name: string; city: string; registration_number: string | null; document_url: string | null; legal_status: string; verified: boolean; created_at: string; contact_name: string | null; contact_phone: string | null; address: string | null; founded_year: number | null; legal_entity_type: string | null; logo_url: string | null; rejection_reason: string | null; applicant_user_id: string | null }>, licenses: licenses.data };
}

export async function fetchTournamentSanctionQueue() {
  await requireAssociationAdmin();
  const { data, error } = await supabase
    .from("tournaments")
    .select("id, name, slug, start_date, end_date, status, sanction_status, sanction_number, referee_assignment_authority, created_at, tournament_categories(code, min_birth_year, max_birth_year)")
    .eq("sanction_status", "submitted")
    .order("created_at");
  if (error) throw error;
  return data;
}

export async function fetchActiveTournamentsMonitoring() {
  await requireAssociationAdmin();
  const { data, error } = await supabase
    .from("tournaments")
    .select("id, name, slug, start_date, end_date, status, sanction_status, sanction_number, referee_assignment_authority, tournament_categories(code, min_birth_year, max_birth_year)")
    .or("sanction_status.eq.submitted,status.in.(open_registration,ongoing)")
    .order("start_date");
  if (error) throw error;
  return data ?? [];
}

export type VerifiedClubDirectoryEntry = {
  id: string;
  name: string;
  city: string;
  registration_number: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  logo_url: string | null;
  legal_status: string;
};

export async function fetchVerifiedClubsDirectory(): Promise<VerifiedClubDirectoryEntry[]> {
  await requireAssociationAdmin();
  const { data, error } = await (supabase as any).rpc("get_verified_clubs_directory");
  if (error) throw error;
  return (data ?? []) as VerifiedClubDirectoryEntry[];
}

export async function fetchActiveRefereeCount(): Promise<number> {
  await requireAssociationAdmin();
  const today = new Date().toISOString().slice(0, 10);
  const { count, error } = await (supabase as any)
    .from("referee_licenses")
    .select("id", { count: "exact", head: true })
    .eq("status", "verified")
    .in("license_level", ["C1_NATIONAL", "GRASSROOTS"])
    .or(`expiry_date.is.null,expiry_date.gte.${today}`);
  if (error) throw error;
  return count ?? 0;
}

export async function fetchRefereeLicenseQueue() {
  await requireAssociationAdmin();
  const { data, error } = await supabase
    .from("referee_licenses")
    .select("id, referee_user_id, referee_name, referee_id_code, license_level, region, issued_year, expiry_date, status, created_at")
    .eq("status", "pending")
    .order("created_at");
  if (error) throw error;
  return data;
}

export async function logAssociationActivity(input: {
  action_type: string;
  target_type: string;
  target_id: string;
  target_name: string;
  notes?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const rpcClient = supabase as unknown as {
    rpc: (
      functionName: string,
      args: Record<string, unknown>,
    ) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
  };
  const { data, error } = await rpcClient.rpc("log_association_activity", {
    p_action_type: input.action_type,
    p_target_type: input.target_type,
    p_target_id: input.target_id,
    p_target_name: input.target_name,
    p_notes: input.notes ?? null,
    p_metadata: input.metadata ?? {},
  });
  if (error) throw error;
  return data as string;
}

export function filterAssociationAuditLogs(
  logs: AssociationAuditLog[],
  filter: AssociationAuditFilter,
): AssociationAuditLog[] {
  if (filter === "all") return logs;
  if (filter === "club") return logs.filter((log) => log.target_type === "club" || log.action_type.includes("club"));
  if (filter === "license") return logs.filter((log) => log.action_type.includes("license") || log.target_type === "coach" || log.target_type === "referee");
  if (filter === "sanction") return logs.filter((log) => log.action_type.includes("sanction"));
  if (filter === "payment") return logs.filter((log) => log.action_type === "verify_payment" || log.target_type === "payment");
  return logs.filter((log) => log.action_type.includes("referee") || log.target_type === "match");
}

const auditActionLabels: Record<string, string> = {
  verify_payment: "Verifikasi Pembayaran",
  verify_kta_dpc: "Verifikasi KTA DPC",
  approve_kta: "Penerbitan KTA",
  reject_kta: "Penolakan KTA",
  review_kta: "Pembaruan KTA",
  verify_club: "Verifikasi SSB",
  reject_club: "Penolakan SSB",
  verify_license: "Verifikasi Lisensi Pelatih",
  reject_license: "Penolakan Lisensi Pelatih",
  sanction_issued: "Sanksi Komdis",
};

export function associationAuditActionLabel(actionType: string): string {
  return auditActionLabels[actionType] ?? actionType.replaceAll("_", " ");
}

const auditTargetLabels: Record<string, string> = {
  payment: "Pembayaran",
  club: "SSB",
  coach: "Pelatih / KTA",
  referee: "Wasit",
  match: "Pertandingan",
  tournament: "Turnamen",
};

export function associationAuditTargetLabel(targetType: string): string {
  return auditTargetLabels[targetType] ?? targetType.replaceAll("_", " ");
}

export async function fetchAssociationAuditLogs(limit = 50): Promise<AssociationAuditLog[]> {
  const { data, error } = await (supabase as any)
    .from("association_audit_logs")
    .select("*, profiles:actor_user_id(display_name)")
    .order("created_at", { ascending: false })
    .limit(Math.max(1, Math.min(limit, 500)));
  if (error) throw error;
  return (data ?? []).map((row: any) => ({
    ...row,
    actor_name: row.profiles?.display_name ?? null,
  })) as AssociationAuditLog[];
}

async function reviewClub(clubId: string, status: "verified" | "rejected", reason?: string, targetName?: string) {
  await requireAssociationAdmin();
  if (status === "rejected") assertRejectionReason(reason ?? "");
  const { error } = await supabase.rpc("review_club_verification", {
    p_club_id: clubId,
    p_status: status,
    ...(reason === undefined ? {} : { p_reason: reason }),
  });
  if (error) throw error;
  let name = targetName ?? clubId;
  if (!targetName) {
    const { data } = await supabase.from("clubs").select("name").eq("id", clubId).maybeSingle();
    name = data?.name ?? clubId;
  }
  await logAssociationActivity({
    action_type: status === "verified" ? "verify_club" : "reject_club",
    target_type: "club",
    target_id: clubId,
    target_name: name,
    notes: reason ?? null,
  });
}

async function reviewCoachLicense(licenseId: string, status: "verified" | "rejected", reason?: string, targetName?: string) {
  await requireAssociationAdmin();
  if (status === "rejected") assertRejectionReason(reason ?? "");
  const { error } = await supabase.rpc("review_coach_license", {
    p_license_id: licenseId,
    p_status: status,
    ...(reason === undefined ? {} : { p_reason: reason }),
  });
  if (error) throw error;
  let name = targetName ?? licenseId;
  if (!targetName) {
    const { data } = await supabase.from("coach_licenses").select("coach_name").eq("id", licenseId).maybeSingle();
    name = data?.coach_name ?? licenseId;
  }
  await logAssociationActivity({
    action_type: status === "verified" ? "verify_license" : "reject_license",
    target_type: "coach",
    target_id: licenseId,
    target_name: name,
    notes: reason ?? null,
  });
}

export const approveClubVerification = (clubId: string) => reviewClub(clubId, "verified");
export const rejectClubVerification = (clubId: string, reason: string) =>
  reviewClub(clubId, "rejected", reason);
export const approveCoachLicense = (licenseId: string) => reviewCoachLicense(licenseId, "verified");
export const rejectCoachLicense = (licenseId: string, reason: string) =>
  reviewCoachLicense(licenseId, "rejected", reason);

async function reviewTournamentSanction(
  tournamentId: string,
  status: "approved" | "rejected",
  sanctionNumber?: string,
  reason?: string,
  refereeAssignmentAuthority?: RefereeAssignmentAuthority,
) {
  await requireAssociationAdmin();
  if (status === "approved") assertSanctionNumber(sanctionNumber ?? "");
  if (status === "rejected") assertRejectionReason(reason ?? "");
  const { error } = await supabase.rpc("review_tournament_sanction", {
    p_tournament_id: tournamentId,
    p_status: status,
    ...(sanctionNumber === undefined ? {} : { p_sanction_number: sanctionNumber.trim() }),
    ...(reason === undefined ? {} : { p_reason: reason.trim() }),
    ...(refereeAssignmentAuthority === undefined
      ? {}
      : { p_referee_assignment_authority: refereeAssignmentAuthority }),
  });
  if (error) throw error;
}

async function reviewRefereeLicense(
  licenseId: string,
  status: "verified" | "rejected",
  reason?: string,
) {
  await requireAssociationAdmin();
  if (status === "rejected") assertRejectionReason(reason ?? "");
  const { error } = await supabase.rpc("review_referee_license", {
    p_license_id: licenseId,
    p_status: status,
    ...(reason === undefined ? {} : { p_reason: reason.trim() }),
  });
  if (error) throw error;
  const { data } = await supabase.from("referee_licenses").select("referee_name").eq("id", licenseId).maybeSingle();
  await logAssociationActivity({
    action_type: status === "verified" ? "verify_license" : "reject_license",
    target_type: "referee",
    target_id: licenseId,
    target_name: data?.referee_name ?? licenseId,
    notes: reason ?? null,
  });
}

export const approveTournamentSanction = (
  tournamentId: string,
  sanctionNumber: string,
  refereeAssignmentAuthority?: RefereeAssignmentAuthority,
) => reviewTournamentSanction(
  tournamentId,
  "approved",
  sanctionNumber,
  undefined,
  refereeAssignmentAuthority,
);
export const rejectTournamentSanction = (tournamentId: string, reason: string) =>
  reviewTournamentSanction(tournamentId, "rejected", undefined, reason);

export async function updateTournamentRefereeDelegation(
  tournamentId: string,
  authority: RefereeAssignmentAuthority,
) {
  await requireAssociationAdmin();
  const { error } = await supabase.rpc("update_tournament_referee_delegation", {
    p_tournament_id: tournamentId,
    p_authority: authority,
  });
  if (error) throw error;
}
export const approveRefereeLicense = (licenseId: string) =>
  reviewRefereeLicense(licenseId, "verified");
export const rejectRefereeLicense = (licenseId: string, reason: string) =>
  reviewRefereeLicense(licenseId, "rejected", reason);

export async function fetchDelegatedMatches(tournamentId?: string): Promise<DelegatedMatch[]> {
  const { data, error } = await (supabase as any).rpc("get_association_delegated_matches", {
    p_tournament_id: tournamentId ?? null,
  });
  if (error) throw error;
  return (data ?? []) as DelegatedMatch[];
}

export async function fetchGrassrootsTalentSummary() {
  const { data, error } = await (supabase as any).rpc("fetch_grassroots_talent_summary");
  if (error) throw error;
  return data as {
    age_distribution: Array<{ category: string; total_players: number }>;
    active_competition_players: number;
    top_talents: Array<{ player_name: string; category: string; club_name: string; caps: number; minutes_played: number; average_rating: number }>;
  };
}

export async function fetchEligibleReferees(): Promise<EligibleReferee[]> {
  const { data, error } = await (supabase as any).rpc("get_eligible_referees_for_assignment");
  if (error) throw error;
  return (data ?? []) as EligibleReferee[];
}

export async function assignMatchReferee(matchId: string, refereeUserId: string): Promise<void> {
  const { error } = await supabase.rpc("assign_match_referee", {
    p_match_id: matchId,
    p_referee_user_id: refereeUserId,
  });
  if (error) throw error;
  await logAssociationActivity({
    action_type: "referee_assigned",
    target_type: "match",
    target_id: matchId,
    target_name: `Wasit ${refereeUserId}`,
    metadata: { referee_user_id: refereeUserId },
  });
}
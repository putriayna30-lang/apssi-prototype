import { supabase } from "@/integrations/supabase/client";

export interface CoachEligibilityResult {
  is_eligible: boolean;
  club_member: { is_valid: boolean; role: "coach" | "admin" | null };
  apssi_kta: { is_valid: boolean; status: string | null; kta_number: string | null };
  pssi_license: { is_valid: boolean; level: string | null; number: string | null };
  sanction: { is_banned: boolean; sk_number: string | null; end_date: string | null };
  ineligibility_reasons: string[];
}

export type CoachHarmonyStatus = "eligible" | "pending" | "ineligible";

export type ClubCoachHarmony = {
  user_id: string;
  member_role: "coach" | "admin";
  name: string;
  photo_url: string | null;
  kta_number: string | null;
  apssi_status: string | null;
  license_level: string | null;
  license_number: string | null;
  license_status: "pending" | "verified" | "rejected" | null;
  sanction_active: boolean;
  harmony_status: CoachHarmonyStatus;
  eligibility: CoachEligibilityResult;
};

export async function fetchCoachEligibility(
  coachUserId: string,
  clubId: string,
): Promise<CoachEligibilityResult> {
  const { data, error } = await (supabase as any).rpc("check_coach_match_eligibility", {
    p_coach_user_id: coachUserId,
    p_club_id: clubId,
  });
  if (error) throw error;
  if (!data) throw new Error("Status kelayakan pelatih tidak tersedia.");
  return data as CoachEligibilityResult;
}

export async function fetchCoachSanctions(coachUserId: string) {
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("disciplinary_sanctions")
    .select("id, target_type, target_id, target_name, issuer_org, violation_category, sanction_type, sk_decision_number, start_date, end_date, status, reason, created_at")
    .eq("target_type", "coach")
    .eq("target_id", coachUserId)
    .eq("status", "active")
    .lte("start_date", today)
    .or(`end_date.is.null,end_date.gte.${today}`)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function fetchClubCoaches(clubId: string): Promise<ClubCoachHarmony[]> {
  if (!clubId) return [];

  const { data: memberships, error: memberError } = await supabase
    .from("club_members")
    .select("user_id, role")
    .eq("club_id", clubId)
    .in("role", ["coach", "admin"]);
  if (memberError) throw memberError;
  if (!memberships?.length) return [];

  const userIds = [...new Set(memberships.map((member) => member.user_id))];
  const [profilesResult, ktaResult, licensesResult, sanctionsResult] = await Promise.all([
    supabase.from("profiles").select("id, display_name, photo_url").in("id", userIds),
    supabase.from("coach_apssi_profiles").select("coach_user_id, full_name, kta_number, registration_status, license_level, license_number").in("coach_user_id", userIds),
    supabase.from("coach_licenses").select("coach_user_id, license_level, license_number, status, expiry_date").in("coach_user_id", userIds).order("issued_year", { ascending: false }),
    supabase.from("disciplinary_sanctions").select("target_id, status, end_date, start_date, sk_decision_number").eq("target_type", "coach").in("target_id", userIds).eq("status", "active"),
  ]);

  for (const result of [profilesResult, ktaResult, licensesResult, sanctionsResult]) {
    if (result.error) throw result.error;
  }

  const profiles = profilesResult.data ?? [];
  const ktas = ktaResult.data ?? [];
  const licenses = licensesResult.data ?? [];
  const sanctions = sanctionsResult.data ?? [];
  const today = new Date().toISOString().slice(0, 10);

  return memberships.map((member) => {
    const profile = profiles.find((item) => item.id === member.user_id);
    const kta = ktas.find((item) => item.coach_user_id === member.user_id);
    const license = licenses.find((item) => item.coach_user_id === member.user_id && item.status === "verified" && (!item.expiry_date || item.expiry_date >= today))
      ?? licenses.find((item) => item.coach_user_id === member.user_id);
    const sanction = sanctions.find((item) =>
      item.target_id === member.user_id
      && item.start_date <= today
      && (!item.end_date || item.end_date >= today)
    );

    const apssiValid = kta?.registration_status === "registered";
    const licenseValid = license?.status === "verified" && (!license.expiry_date || license.expiry_date >= today);
    const sanctionActive = Boolean(sanction);
    const harmonyStatus: CoachHarmonyStatus = !apssiValid || !licenseValid || sanctionActive
      ? sanctionActive || !licenseValid ? "ineligible" : "pending"
      : "eligible";

    const eligibility: CoachEligibilityResult = {
      is_eligible: harmonyStatus === "eligible",
      club_member: { is_valid: true, role: member.role as "coach" | "admin" },
      apssi_kta: { is_valid: apssiValid, status: kta?.registration_status ?? null, kta_number: kta?.kta_number ?? null },
      pssi_license: { is_valid: licenseValid, level: license?.license_level ?? null, number: license?.license_number ?? null },
      sanction: { is_banned: sanctionActive, sk_number: sanction?.sk_decision_number ?? null, end_date: sanction?.end_date ?? null },
      ineligibility_reasons: sanctionActive
        ? ["Pelatih sedang terkena sanksi Komdis aktif."]
        : !licenseValid
          ? ["Lisensi PSSI belum terverifikasi atau kedaluwarsa."]
          : !apssiValid
            ? ["KTA APSSI belum aktif."]
            : [],
    };

    return {
      user_id: member.user_id,
      member_role: member.role as "coach" | "admin",
      name: profile?.display_name ?? kta?.full_name ?? "Pelatih",
      photo_url: profile?.photo_url ?? null,
      kta_number: kta?.kta_number ?? null,
      apssi_status: kta?.registration_status ?? null,
      license_level: license?.license_level ?? null,
      license_number: license?.license_number ?? null,
      license_status: license?.status ?? null,
      sanction_active: sanctionActive,
      harmony_status: harmonyStatus,
      eligibility,
    };
  });
}

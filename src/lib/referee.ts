import { supabase } from "@/integrations/supabase/client";

type RefereeRpcName =
  | "assign_match_referee"
  | "confirm_match_assignment"
  | "submit_match_referee_report";

type RefereeRpcArgs = Record<string, string | null>;

export type AccreditedReferee = {
  userId: string;
  name: string;
  licenseLevel: string;
  registrationCode: string;
  expiryDate: string | null;
};

async function callRefereeRpc(name: RefereeRpcName, args: RefereeRpcArgs) {
  const rpc = supabase.rpc as unknown as (
    functionName: RefereeRpcName,
    parameters: RefereeRpcArgs,
  ) => Promise<{ error: unknown | null }>;
  const { error } = await rpc(name, args);
  if (error) {
    const message = getRefereeRpcErrorMessage(error);
    if (message.includes("wewenang eksklusif Asosiasi")) {
      throw new Error(message, { cause: error });
    }
    throw error;
  }
}

export function getRefereeRpcErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    return String(error.message);
  }
  return "Terjadi kesalahan saat memproses penugasan wasit.";
}

export function assignMatchReferee(matchId: string, refereeUserId: string | null) {
  return callRefereeRpc("assign_match_referee", {
    p_match_id: matchId,
    p_referee_user_id: refereeUserId,
  });
}

export function confirmMatchAssignment(matchId: string) {
  return callRefereeRpc("confirm_match_assignment", { p_match_id: matchId });
}

export function validateMatchRefereeReport(
  refereeNotes: string,
  incidentReport: string,
  matchStatus?: string,
) {
  if (matchStatus !== undefined && matchStatus !== "completed") {
    throw new Error("Laporan resmi hanya dapat dikirim setelah pertandingan selesai.");
  }
  if (!refereeNotes.trim() && !incidentReport.trim()) {
    throw new Error("Isi catatan wasit atau laporan insiden sebelum mengirim.");
  }
}

export async function submitMatchRefereeReport(
  matchId: string,
  refereeNotes: string,
  incidentReport: string,
  matchStatus?: string,
) {
  validateMatchRefereeReport(refereeNotes, incidentReport, matchStatus);
  return callRefereeRpc("submit_match_referee_report", {
    p_match_id: matchId,
    p_referee_notes: refereeNotes.trim(),
    p_incident_report: incidentReport.trim(),
  });
}

export async function fetchAccreditedReferees(): Promise<AccreditedReferee[]> {
  const today = new Date().toISOString().slice(0, 10);
  const { data: licenses, error: licenseError } = await supabase
    .from("referee_licenses")
    .select("referee_user_id, referee_name, referee_id_code, license_level, expiry_date")
    .eq("status", "verified")
    .or(`expiry_date.is.null,expiry_date.gte.${today}`)
    .order("referee_name", { ascending: true });
  if (licenseError) throw licenseError;
  if (!licenses.length) return [];

  const userIds = [...new Set(licenses.map((license) => license.referee_user_id))];
  const { data: profiles, error: profileError } = await supabase
    .from("profiles")
    .select("id, display_name")
    .in("id", userIds);
  if (profileError) throw profileError;

  const profileNames = new Map(profiles.map((profile) => [profile.id, profile.display_name]));
  const uniqueReferees = new Map<string, AccreditedReferee>();
  for (const license of licenses) {
    if (uniqueReferees.has(license.referee_user_id)) continue;
    uniqueReferees.set(license.referee_user_id, {
      userId: license.referee_user_id,
      name: profileNames.get(license.referee_user_id) || license.referee_name,
      licenseLevel: license.license_level,
      registrationCode: license.referee_id_code,
      expiryDate: license.expiry_date,
    });
  }
  return [...uniqueReferees.values()];
}
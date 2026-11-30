import { supabase } from "@/integrations/supabase/client";

type RefereeRpcName =
  | "assign_match_referee"
  | "confirm_match_assignment"
  | "submit_match_referee_report";

type RefereeRpcArgs = Record<string, string | null>;

async function callRefereeRpc(name: RefereeRpcName, args: RefereeRpcArgs) {
  const rpc = supabase.rpc as unknown as (
    functionName: RefereeRpcName,
    parameters: RefereeRpcArgs,
  ) => Promise<{ error: unknown | null }>;
  const { error } = await rpc(name, args);
  if (error) throw error;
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

export function submitMatchRefereeReport(
  matchId: string,
  refereeNotes: string,
  incidentReport: string,
) {
  return callRefereeRpc("submit_match_referee_report", {
    p_match_id: matchId,
    p_referee_notes: refereeNotes,
    p_incident_report: incidentReport,
  });
}
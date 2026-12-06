import { disciplineSupabase as supabase } from "@/integrations/supabase/discipline.types";

export type SanctionTargetType = "coach" | "club" | "referee";
export type SanctionType = "teguran" | "denda" | "skorsing_sementara" | "banned_permanen";

function parseSanctionType(value: string): SanctionType {
  if (value === "teguran" || value === "denda" || value === "skorsing_sementara" || value === "banned_permanen") return value;
  throw new Error("Jenis sanksi tidak dikenali.");
}

function parseSanctionTarget(value: string): SanctionTargetType {
  if (value === "coach" || value === "club" || value === "referee") return value;
  throw new Error("Target sanksi tidak dikenali.");
}

export type ActiveSanction = {
  id: string;
  target_type: SanctionTargetType;
  target_id: string;
  target_name: string;
  issuer_org: string;
  violation_category: string;
  sanction_type: SanctionType;
  sk_decision_number: string;
  start_date: string;
  end_date: string | null;
  status: string;
  reason: string;
  revoke_reason: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type EntityBanStatus = {
  is_banned: boolean;
  sanction_type: SanctionType | null;
  sk_decision_number: string | null;
  violation_category: string | null;
  end_date: string | null;
};

export type SanctionInput = {
  targetType: SanctionTargetType;
  targetId: string;
  targetName: string;
  issuerOrg: "apssi_provinsi" | "apssi_kab_kota" | "association_komdis";
  violationCategory:
    | "pencurian_umur"
    | "pemalsuan_dokumen"
    | "pelanggaran_lisensi"
    | "kekerasan_etika"
    | "manipulasi_pertandingan"
    | "pemain_ilegal"
    | "indisipliner_lainnya";
  sanctionType: SanctionType;
  skDecisionNumber: string;
  reason: string;
  endDate?: string | null;
};

export function buildSanctionInput(
  values: Omit<SanctionInput, "issuerOrg">,
  issuerOrg: SanctionInput["issuerOrg"] = "apssi_provinsi",
): SanctionInput {
  if (!values.targetId || !values.targetName) throw new Error("Pilih target sanksi.");
  if (!values.skDecisionNumber.trim()) throw new Error("Nomor SK Keputusan wajib diisi.");
  if (!values.reason.trim()) throw new Error("Alasan putusan wajib diisi.");
  if (values.sanctionType === "banned_permanen" && values.endDate) {
    throw new Error("Banned permanen tidak menggunakan tanggal berakhir.");
  }
  return {
    ...values,
    issuerOrg,
    skDecisionNumber: values.skDecisionNumber.trim(),
    reason: values.reason.trim(),
    endDate: values.endDate || null,
  };
}

export function isDisciplinarySanctionActive(
  sanction: { status: string; end_date: string | null },
  today = new Date().toISOString().slice(0, 10),
) {
  return sanction.status === "active" && (sanction.end_date === null || sanction.end_date >= today);
}

export function isBlockingSanction(
  sanction: {
    status: string;
    sanction_type: SanctionType;
    end_date: string | null;
    target_type?: SanctionTargetType;
    violation_category?: string;
  },
  today?: string,
) {
  return (
    isDisciplinarySanctionActive(sanction, today) &&
    (sanction.sanction_type === "skorsing_sementara" ||
      sanction.sanction_type === "banned_permanen" ||
      (sanction.target_type === "club" &&
        (sanction.violation_category === "pencurian_umur" ||
          sanction.violation_category === "pemalsuan_dokumen")))
  );
}

export function canRestoreSanctionedEntity(
  remainingSanctions: Array<{ status: string; end_date: string | null }>,
  today?: string,
) {
  return !remainingSanctions.some((sanction) => isDisciplinarySanctionActive(sanction, today));
}

export async function fetchActiveSanctions(filter?: {
  targetType?: SanctionTargetType;
  status?: string;
}) {
  let query = supabase
    .from("disciplinary_sanctions")
    .select(
      "id, target_type, target_id, target_name, issuer_org, violation_category, sanction_type, sk_decision_number, start_date, end_date, status, reason, revoke_reason, created_by, created_at, updated_at",
    )
    .eq("status", filter?.status ?? "active")
    .order("created_at", { ascending: false });
  if (filter?.targetType) query = query.eq("target_type", filter.targetType);
  if ((filter?.status ?? "active") === "active") {
    query = query.or(`end_date.is.null,end_date.gte.${new Date().toISOString().slice(0, 10)}`);
  }
  const { data, error } = await query;
  if (error) throw error;
  return data.map((row): ActiveSanction => ({ ...row, target_type: parseSanctionTarget(row.target_type), sanction_type: parseSanctionType(row.sanction_type) }));
}

export async function fetchAssociationSanctions(): Promise<ActiveSanction[]> {
  const { data, error } = await supabase
    .from("disciplinary_sanctions")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as ActiveSanction[];
}

export async function revokeDisciplinarySanction(sanctionId: string, reason: string) {
  return revokeSanction(sanctionId, reason);
}

export async function checkEntityBan(
  targetType: SanctionTargetType,
  targetId: string,
): Promise<EntityBanStatus> {
  const { data, error } = await supabase.rpc("check_entity_ban_status", {
    p_target_type: targetType,
    p_target_id: targetId,
  });
  if (error) throw error;
  const status = data?.[0];
  return (
    status ? { ...status, sanction_type: status.sanction_type === null ? null : parseSanctionType(status.sanction_type) } : {
      is_banned: false,
      sanction_type: null,
      sk_decision_number: null,
      violation_category: null,
      end_date: null,
    }
  );
}

export async function issueSanction(input: SanctionInput) {
  const { data, error } = await supabase.rpc("issue_disciplinary_sanction", {
    p_target_type: input.targetType,
    p_target_id: input.targetId,
    p_target_name: input.targetName,
    p_issuer_org: input.issuerOrg,
    p_violation_category: input.violationCategory,
    p_sanction_type: input.sanctionType,
    p_sk_decision_number: input.skDecisionNumber,
    p_reason: input.reason,
    ...(input.endDate == null ? {} : { p_end_date: input.endDate }),
  });
  if (error) throw error;
  if (input.issuerOrg === "association_komdis") {
    const { error: auditError } = await supabase.rpc("log_association_activity", {
      p_action_type: "sanction_issued",
      p_target_type: input.targetType,
      p_target_id: input.targetId,
      p_target_name: input.targetName,
      p_notes: input.reason,
      p_metadata: {
        sanction_type: input.sanctionType,
        violation_category: input.violationCategory,
        sk_decision_number: input.skDecisionNumber,
        end_date: input.endDate ?? null,
      },
    });
    if (auditError) throw auditError;
  }
  return data;
}

export async function revokeSanction(sanctionId: string, reason: string) {
  if (!reason.trim()) throw new Error("Alasan pencabutan sanksi wajib diisi.");
  let sanctionRow: { target_type?: string; target_id?: string; target_name?: string } | null = null;
  if (typeof (supabase as any).from === "function") {
    try {
      const { data } = await (supabase as any)
        .from("disciplinary_sanctions")
        .select("target_type, target_id, target_name")
        .eq("id", sanctionId)
        .maybeSingle();
      sanctionRow = data ?? null;
    } catch {
      sanctionRow = null;
    }
  }
  const { error } = await supabase.rpc("revoke_disciplinary_sanction", {
    p_sanction_id: sanctionId,
    p_revoke_reason: reason.trim(),
  });
  if (error) throw error;
  const { error: auditError } = await supabase.rpc("log_association_activity", {
    p_action_type: "sanction_revoked",
    p_target_type: parseSanctionTarget(sanctionRow?.target_type ?? "club"),
    p_target_id: sanctionRow?.target_id ?? sanctionId,
    p_target_name: sanctionRow?.target_name ?? `Sanksi ${sanctionId}`,
    p_notes: reason.trim(),
    p_metadata: {},
  });
  if (auditError) throw auditError;
}

export type MatchCardEvent = {
  matchId: string;
  eventType: "yellow_card" | "red_card";
};

export type MatchCardHistory = {
  matchId: string;
  cards: MatchCardEvent["eventType"][];
};

export type SuspensionReason = "red_card" | "two_yellow_cards" | "unpaid_card_fine" | null;

export type PlayerSuspensionStatus = {
  suspended: boolean;
  reason: SuspensionReason;
  yellow_cards: number;
  red_cards: number;
  has_unpaid_fines: boolean;
  unpaid_fine_amount: number;
  unpaid_fine_count: number;
  has_overdue_fines?: boolean;
  overdue_fine_amount?: number;
  overdue_fine_count?: number;
};

export type CardFineRecord = {
  amount: number;
  status: "pending" | "paid";
  dueDate?: string;
  matchId?: string;
  isOverdue?: boolean;
};

export function calculateCardAccumulation(events: MatchCardEvent[]) {
  return events.reduce(
    (result, event) => {
      if (event.eventType === "yellow_card") result.yellow += 1;
      if (event.eventType === "red_card") result.red += 1;
      return result;
    },
    { yellow: 0, red: 0 },
  );
}

export function isPlayerSuspended(history: MatchCardHistory[], currentMatchIndex: number) {
  return calculatePlayerSuspensionStatus(history, currentMatchIndex, [], false).suspended;
}

export function calculatePlayerSuspensionStatus(
  history: MatchCardHistory[],
  currentMatchIndex: number,
  cardFines: CardFineRecord[] = [],
  enforceFineSuspension = true,
  options?: { evaluationDate?: string; targetMatchKickoff?: string },
): PlayerSuspensionStatus {
  let yellow = 0;
  let red = 0;
  let suspendedMatches = 0;
  let cardReason: SuspensionReason = null;

  for (let index = 0; index < Math.min(currentMatchIndex, history.length); index += 1) {
    if (suspendedMatches > 0) {
      suspendedMatches -= 1;
      continue;
    }

    const cards = history[index]?.cards ?? [];
    if (cards.includes("red_card")) {
      red += cards.filter((card) => card === "red_card").length;
      yellow = 0;
      suspendedMatches = 1;
      cardReason = "red_card";
      continue;
    }

    const yellowCount = cards.filter((card) => card === "yellow_card").length;
    yellow += yellowCount;
    if (yellow >= 2) {
      yellow = 0;
      suspendedMatches = 1;
      cardReason = "two_yellow_cards";
    }
  }

  const pendingFines = cardFines.filter((fine) => fine.status === "pending");
  const hasUnpaidFines = pendingFines.length > 0;
  const unpaidFineAmount = pendingFines.reduce((total, fine) => total + fine.amount, 0);
  const evaluationDate = options?.evaluationDate ?? options?.targetMatchKickoff?.slice(0, 10);
  const overdueFines = pendingFines.filter((fine) => {
    if (typeof fine.isOverdue === "boolean") return fine.isOverdue;
    if (fine.dueDate && evaluationDate) return fine.dueDate <= evaluationDate;
    return true;
  });
  const overdueFineAmount = overdueFines.reduce((total, fine) => total + fine.amount, 0);
  const suspendedByCards = suspendedMatches > 0;
  const suspendedByFines = !suspendedByCards && enforceFineSuspension && overdueFines.length > 0;

  return {
    suspended: suspendedByCards || suspendedByFines,
    reason: suspendedByCards ? cardReason : suspendedByFines ? "unpaid_card_fine" : null,
    yellow_cards: yellow,
    red_cards: red,
    has_unpaid_fines: hasUnpaidFines,
    unpaid_fine_amount: unpaidFineAmount,
    unpaid_fine_count: pendingFines.length,
    has_overdue_fines: overdueFines.length > 0,
    overdue_fine_amount: overdueFineAmount,
    overdue_fine_count: overdueFines.length,
  };
}

export function generateCertificateNumber(tournamentSlug: string, footballId: string) {
  const tournamentCode = tournamentSlug
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toUpperCase();
  const playerCode = footballId
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 8)
    .toUpperCase();
  return `CERT-${tournamentCode}-${playerCode}`;
}

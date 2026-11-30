import type { PlayerSuspensionStatus, SuspensionReason } from "@/lib/discipline";

type LineupPlayer = {
  playerId: string;
  playerName: string;
  lineupType: "starter" | "substitute";
  jerseyNumber: number;
};

export function getSuspensionNotice(status: PlayerSuspensionStatus | undefined) {
  if (!status) return null;

  const unpaidFineNotice =
    status.has_unpaid_fines && status.unpaid_fine_amount > 0
      ? `Denda kartu tertunda Rp${status.unpaid_fine_amount.toLocaleString("id-ID")}`
      : null;

  if (status.suspended) {
    if (status.reason === "unpaid_card_fine") {
      return {
        tone: "danger" as const,
        label: `Tersuspensi (Denda Rp${status.unpaid_fine_amount.toLocaleString("id-ID")} belum lunas)`,
        showPaymentLink: true,
      };
    }
    if (status.reason === "two_yellow_cards") {
      return {
        tone: "danger" as const,
        label: ["Skorsing: Akumulasi 2 Kartu Kuning", unpaidFineNotice]
          .filter(Boolean)
          .join(" · "),
        showPaymentLink: false,
      };
    }
    if (status.reason === "red_card") {
      return {
        tone: "danger" as const,
        label: ["Skorsing: Kartu Merah Langsung", unpaidFineNotice]
          .filter(Boolean)
          .join(" · "),
        showPaymentLink: false,
      };
    }
    return {
      tone: "danger" as const,
      label: "Tersuspensi dan tidak boleh didaftarkan ke DSP",
      showPaymentLink: false,
    };
  }

  if (status.has_unpaid_fines) {
    return {
      tone: "warning" as const,
      label: unpaidFineNotice
        ? `Ada ${unpaidFineNotice[0].toLowerCase()}${unpaidFineNotice.slice(1)}`
        : "Ada denda kartu tertunda",
      showPaymentLink: true,
    };
  }

  return null;
}

export function suspensionReasonLabel(reason: SuspensionReason) {
  if (reason === "unpaid_card_fine") return "denda kartu belum lunas";
  if (reason === "two_yellow_cards") return "akumulasi 2 kartu kuning";
  if (reason === "red_card") return "kartu merah langsung";
  return "sanksi aktif";
}

export function findSuspendedLineupPlayer<T extends LineupPlayer>(
  draft: T[],
  statuses: ReadonlyMap<string, PlayerSuspensionStatus> | undefined,
) {
  return draft.find((row) => {
    const active = row.lineupType === "starter" || row.jerseyNumber > 0;
    return active && statuses?.get(row.playerId)?.suspended === true;
  });
}
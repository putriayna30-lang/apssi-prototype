import { describe, expect, it } from "vitest";
import type { PlayerSuspensionStatus } from "../src/lib/discipline";
import {
  findSuspendedLineupPlayer,
  getSuspensionNotice,
  suspensionReasonLabel,
} from "../src/lib/lineup-suspension";

const suspendedByFine: PlayerSuspensionStatus = {
  suspended: true,
  reason: "unpaid_card_fine",
  yellow_cards: 0,
  red_cards: 0,
  has_unpaid_fines: true,
  unpaid_fine_amount: 150_000,
  unpaid_fine_count: 1,
};

const eligibleWithPaidFine: PlayerSuspensionStatus = {
  suspended: false,
  reason: null,
  yellow_cards: 0,
  red_cards: 0,
  has_unpaid_fines: false,
  unpaid_fine_amount: 0,
  unpaid_fine_count: 0,
};

const draftPlayer = (lineupType: "starter" | "substitute", jerseyNumber: number) => ({
  playerId: "player-1",
  playerName: "Bima",
  lineupType,
  jerseyNumber,
});

describe("lineup suspension enforcement", () => {
  it("rejects a suspended starter with an unpaid card fine", () => {
    const player = findSuspendedLineupPlayer(
      [draftPlayer("starter", 7)],
      new Map([["player-1", suspendedByFine]]),
    );

    expect(player?.playerName).toBe("Bima");
    expect(suspensionReasonLabel(suspendedByFine.reason)).toBe("denda kartu belum lunas");
  });

  it("rejects a suspended substitute with an active jersey number", () => {
    const player = findSuspendedLineupPlayer(
      [draftPlayer("substitute", 12)],
      new Map([["player-1", suspendedByFine]]),
    );

    expect(player?.lineupType).toBe("substitute");
  });

  it("allows an unsuspended player, including after the fine is paid", () => {
    expect(
      findSuspendedLineupPlayer(
        [draftPlayer("starter", 7)],
        new Map([["player-1", eligibleWithPaidFine]]),
      ),
    ).toBeUndefined();
    expect(
      findSuspendedLineupPlayer(
        [draftPlayer("substitute", 0)],
        new Map([["player-1", suspendedByFine]]),
      ),
    ).toBeUndefined();
  });

  it("formats strict suspension and pending fine notices", () => {
    expect(getSuspensionNotice(suspendedByFine)).toEqual({
      tone: "danger",
      label: "Tersuspensi (Denda Rp150.000 telah jatuh tempo)",
      showPaymentLink: true,
    });
    expect(
      getSuspensionNotice({ ...eligibleWithPaidFine, has_unpaid_fines: true }),
    ).toMatchObject({
      tone: "warning",
      label: "Ada denda kartu tertunda Rp0 (belum jatuh tempo)",
      showPaymentLink: true,
    });
    expect(
      getSuspensionNotice({ ...eligibleWithPaidFine, suspended: true, reason: "two_yellow_cards" })
        ?.label,
    ).toBe("Skorsing: Akumulasi 2 Kartu Kuning");
    expect(
      getSuspensionNotice({ ...eligibleWithPaidFine, suspended: true, reason: "red_card" })?.label,
    ).toBe("Skorsing: Kartu Merah Langsung");
  });
});
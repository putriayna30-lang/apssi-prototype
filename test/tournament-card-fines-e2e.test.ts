import { describe, expect, it } from "vitest";
import {
  calculatePlayerSuspensionStatus,
  type CardFineRecord,
  type MatchCardHistory,
} from "../src/lib/discipline";
import {
  findSuspendedLineupPlayer,
  getSuspensionNotice,
} from "../src/lib/lineup-suspension";
import {
  buildTournamentRulesPayload,
  calculateCardFine,
  type TournamentRules,
} from "../src/lib/tournament-rules";

describe("tournament card fine lifecycle e2e", () => {
  it("validates rules, enforces unpaid fines, and restores lineup eligibility after payment", () => {
    const tournamentRules: TournamentRules = {
      id: "rules-1",
      tournament_id: "tournament-1",
      yellow_card_fine: 25_000,
      red_card_fine: 50_000,
      two_yellow_fine: 50_000,
      enforce_fine_suspension: true,
      payment_deadline_type: "before_next_match",
      bank_name: null,
      bank_account_number: null,
      bank_account_holder: null,
      qris_image_url: null,
      contact_whatsapp: null,
      half_duration_minutes: 20,
      extra_rules: {},
    };

    const rulesPayload = buildTournamentRulesPayload(tournamentRules);
    expect(rulesPayload).toMatchObject({
      tournament_id: "tournament-1",
      yellow_card_fine: 25_000,
      red_card_fine: 50_000,
      two_yellow_fine: 50_000,
      enforce_fine_suspension: true,
      payment_deadline_type: "before_next_match",
    });
    expect(calculateCardFine("red_card", tournamentRules)).toBe(50_000);
    expect(calculateCardFine("yellow_card", tournamentRules)).toBe(25_000);

    const player1History: MatchCardHistory[] = [
      { matchId: "match-1", cards: ["red_card"] },
    ];
    const player2History: MatchCardHistory[] = [
      { matchId: "match-1", cards: ["yellow_card"] },
    ];
    const player1Fines: CardFineRecord[] = [{ amount: 50_000, status: "pending" }];
    const player2Fines: CardFineRecord[] = [
      {
        amount: 25_000,
        status: "pending",
        dueDate: "2026-12-05",
        matchId: "match-1",
        isOverdue: false,
      },
    ];
    const player3Fines: CardFineRecord[] = [{ amount: 30_000, status: "pending" }];

    const player1Status = calculatePlayerSuspensionStatus(player1History, 1, player1Fines, true);
    const player2Status = calculatePlayerSuspensionStatus(player2History, 1, player2Fines, true, {
      evaluationDate: "2026-12-01",
      targetMatchKickoff: "2026-12-05T10:00:00.000Z",
    });
    const player3Status = calculatePlayerSuspensionStatus([], 0, player3Fines, true);

    expect(player1Status).toMatchObject({
      suspended: true,
      reason: "red_card",
      has_unpaid_fines: true,
      unpaid_fine_amount: 50_000,
    });
    expect(player2Status).toMatchObject({
      suspended: false,
      has_unpaid_fines: true,
      unpaid_fine_amount: 25_000,
      has_overdue_fines: false,
      overdue_fine_amount: 0,
    });
    expect(player3Status).toMatchObject({
      suspended: true,
      reason: "unpaid_card_fine",
      has_unpaid_fines: true,
      unpaid_fine_amount: 30_000,
    });

    const statuses = new Map([
      ["player-1", player1Status],
      ["player-2", player2Status],
      ["player-3", player3Status],
    ]);
    const player1Starter = {
      playerId: "player-1",
      playerName: "Pemain 1",
      lineupType: "starter" as const,
      jerseyNumber: 9,
    };
    const player2Starter = {
      playerId: "player-2",
      playerName: "Pemain 2",
      lineupType: "starter" as const,
      jerseyNumber: 10,
    };
    const player3Substitute = {
      playerId: "player-3",
      playerName: "Pemain 3",
      lineupType: "substitute" as const,
      jerseyNumber: 12,
    };

    expect(findSuspendedLineupPlayer([player1Starter], statuses)?.playerId).toBe("player-1");
    expect(findSuspendedLineupPlayer([player3Substitute], statuses)?.playerId).toBe("player-3");
    expect(findSuspendedLineupPlayer([player2Starter], statuses)).toBeUndefined();

    const player1Notice = getSuspensionNotice(player1Status);
    expect(player1Notice?.tone).toBe("danger");
    expect(player1Notice?.label).toContain("Skorsing: Kartu Merah Langsung");
    expect(player1Notice?.label).toContain("Denda kartu tertunda Rp50.000");
    expect(getSuspensionNotice(player2Status)).toMatchObject({
      tone: "warning",
      label: "Ada denda kartu tertunda Rp25.000 (belum jatuh tempo)",
    });
    expect(getSuspensionNotice(player3Status)).toMatchObject({
      tone: "danger",
      label: "Tersuspensi (Denda Rp30.000 telah jatuh tempo)",
    });

    const player2DueStatus = calculatePlayerSuspensionStatus(
      player2History,
      1,
      [{ ...player2Fines[0], isOverdue: undefined }],
      true,
      { evaluationDate: "2026-12-05" },
    );
    expect(player2DueStatus).toMatchObject({
      suspended: true,
      reason: "unpaid_card_fine",
      has_unpaid_fines: true,
      has_overdue_fines: true,
      overdue_fine_amount: 25_000,
    });

    player3Fines[0] = { amount: 30_000, status: "paid" };
    const player3PaidStatus = calculatePlayerSuspensionStatus([], 0, player3Fines, true);
    expect(player3PaidStatus).toMatchObject({
      suspended: false,
      reason: null,
      has_unpaid_fines: false,
    });
    expect(
      findSuspendedLineupPlayer(
        [{ ...player1Starter, playerId: "player-3" }],
        new Map([["player-3", player3PaidStatus]]),
      ),
    ).toBeUndefined();
    expect(
      findSuspendedLineupPlayer(
        [player3Substitute],
        new Map([["player-3", player3PaidStatus]]),
      ),
    ).toBeUndefined();

    const rulesWithoutFineSuspension = { ...tournamentRules, enforce_fine_suspension: false };
    const player3WarningStatus = calculatePlayerSuspensionStatus(
      [],
      0,
      [{ amount: 30_000, status: "pending" }],
      rulesWithoutFineSuspension.enforce_fine_suspension,
    );
    expect(player3WarningStatus).toMatchObject({
      suspended: false,
      has_unpaid_fines: true,
      unpaid_fine_amount: 30_000,
    });
    expect(getSuspensionNotice(player3WarningStatus)).toMatchObject({
      tone: "warning",
      label: "Ada denda kartu tertunda Rp30.000 (belum jatuh tempo)",
    });
  });
});
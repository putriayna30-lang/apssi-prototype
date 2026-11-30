import { describe, expect, it } from "vitest";
import { calculatePlayerSuspensionStatus } from "../src/lib/discipline";
import {
  buildTournamentRulesPayload,
  calculateCardFine,
  createDefaultTournamentRules,
  type TournamentRules,
} from "../src/lib/tournament-rules";

const rules: TournamentRules = {
  id: "rules-1",
  tournament_id: "tournament-1",
  yellow_card_fine: 30_000,
  red_card_fine: 75_000,
  two_yellow_fine: 60_000,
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

describe("tournament rules form helpers", () => {
  it("menyediakan nilai default form regulasi", () => {
    expect(createDefaultTournamentRules("tournament-1")).toMatchObject({
      tournament_id: "tournament-1",
      yellow_card_fine: 25_000,
      red_card_fine: 50_000,
      two_yellow_fine: 50_000,
      enforce_fine_suspension: true,
      payment_deadline_type: "before_next_match",
      half_duration_minutes: 20,
      extra_rules: {},
    });
  });

  it("menolak nominal denda negatif", () => {
    expect(() =>
      buildTournamentRulesPayload({ tournament_id: "tournament-1", yellow_card_fine: -1 }),
    ).toThrow("Nominal denda tidak boleh negatif");
  });

  it("membangun payload upsert per turnamen tanpa id baris", () => {
    expect(
      buildTournamentRulesPayload({
        id: "old-row-id",
        tournament_id: "tournament-1",
        yellow_card_fine: 40_000,
        bank_name: "BCA",
      }),
    ).toMatchObject({
      tournament_id: "tournament-1",
      yellow_card_fine: 40_000,
      bank_name: "BCA",
    });
    expect(
      buildTournamentRulesPayload({
        id: "old-row-id",
        tournament_id: "tournament-1",
      }),
    ).not.toHaveProperty("id");
  });
});

describe("calculateCardFine", () => {
  it("menggunakan nominal sesuai jenis kartu dan aturan turnamen", () => {
    expect(calculateCardFine("yellow_card", rules)).toBe(30_000);
    expect(calculateCardFine("red_card", rules)).toBe(75_000);
  });
});

describe("calculatePlayerSuspensionStatus", () => {
  it("menangguhkan pemain setelah dua kartu kuning", () => {
    const status = calculatePlayerSuspensionStatus(
      [
        { matchId: "match-1", cards: ["yellow_card"] },
        { matchId: "match-2", cards: ["yellow_card"] },
      ],
      2,
    );

    expect(status.suspended).toBe(true);
    expect(status.reason).toBe("two_yellow_cards");
  });

  it("menangguhkan pemain langsung setelah kartu merah", () => {
    const status = calculatePlayerSuspensionStatus(
      [{ matchId: "match-1", cards: ["red_card"] }],
      1,
    );

    expect(status.suspended).toBe(true);
    expect(status.reason).toBe("red_card");
  });

  it("menangguhkan pemain karena denda kartu yang belum dibayar", () => {
    const status = calculatePlayerSuspensionStatus(
      [],
      0,
      [
        { amount: 25_000, status: "pending" },
        { amount: 50_000, status: "pending" },
      ],
      true,
    );

    expect(status).toMatchObject({
      suspended: true,
      reason: "unpaid_card_fine",
      has_unpaid_fines: true,
      unpaid_fine_amount: 75_000,
      unpaid_fine_count: 2,
    });
  });

  it("tidak menangguhkan jika denda sudah lunas dan tidak ada akumulasi kartu", () => {
    const status = calculatePlayerSuspensionStatus(
      [],
      0,
      [{ amount: 25_000, status: "paid" }],
      true,
    );

    expect(status).toMatchObject({
      suspended: false,
      reason: null,
      has_unpaid_fines: false,
      unpaid_fine_amount: 0,
      unpaid_fine_count: 0,
    });
  });

  it("mengizinkan pemain saat aturan menonaktifkan suspensi karena denda", () => {
    const status = calculatePlayerSuspensionStatus(
      [],
      0,
      [{ amount: 25_000, status: "pending" }],
      false,
    );

    expect(status).toMatchObject({
      suspended: false,
      reason: null,
      has_unpaid_fines: true,
      unpaid_fine_amount: 25_000,
      unpaid_fine_count: 1,
    });
  });

  it("mempertahankan prioritas suspensi kartu atas tunggakan denda", () => {
    const status = calculatePlayerSuspensionStatus(
      [{ matchId: "match-1", cards: ["red_card"] }],
      1,
      [{ amount: 25_000, status: "pending" }],
      true,
    );

    expect(status.suspended).toBe(true);
    expect(status.reason).toBe("red_card");
  });
});

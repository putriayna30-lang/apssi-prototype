import { describe, expect, it } from "vitest";
import { calculateMatchScore, validateEventInput } from "../src/lib/match-events";

const lineup = [
  { playerId: "captain", lineupType: "starter" as const, checkedIn: true },
  { playerId: "striker", lineupType: "starter" as const, checkedIn: true },
  { playerId: "reserve", lineupType: "substitute" as const, checkedIn: true },
];

describe("calculateMatchScore", () => {
  it("menghitung gol, penalti, dan own goal ke tim lawan", () => {
    const score = calculateMatchScore([
      { eventType: "goal", teamId: "home", minute: 12 },
      { eventType: "penalty_goal", teamId: "home", minute: 44 },
      { eventType: "goal", teamId: "away", minute: 50 },
      { eventType: "own_goal", teamId: "away", minute: 70 },
    ], "home", "away");

    expect(score).toEqual({ home: 3, away: 1 });
  });
});

describe("validateEventInput", () => {
  it("menerima pergantian starter ke cadangan yang check-in", () => {
    expect(validateEventInput({
      eventType: "substitution",
      teamId: "home",
      playerId: "captain",
      subInPlayerId: "reserve",
      minute: 60,
    }, lineup).valid).toBe(true);
  });

  it("menolak pemain pergantian yang belum check-in", () => {
    const result = validateEventInput({
      eventType: "goal",
      teamId: "home",
      playerId: "not-lineup",
      minute: 25,
    }, lineup);

    expect(result.valid).toBe(false);
    expect(result.errors.join(" ")).toContain("DSP");
  });

  it("menolak pemain keluar yang bukan starter", () => {
    const result = validateEventInput({
      eventType: "substitution",
      teamId: "home",
      playerId: "reserve",
      subInPlayerId: "captain",
      minute: 75,
    }, lineup);

    expect(result.valid).toBe(false);
    expect(result.errors.join(" ")).toContain("starter");
  });
});

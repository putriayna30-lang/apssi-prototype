import { describe, expect, it } from "vitest";
import { aggregatePlayerMatchStats, calculateStandings } from "../src/lib/standings";

describe("calculateStandings", () => {
  it("menghitung poin, GD, dan urutan deterministik", () => {
    const standings = calculateStandings([
      { status: "completed", homeTeamId: "a", awayTeamId: "b", homeScore: 3, awayScore: 1 },
      { status: "completed", homeTeamId: "b", awayTeamId: "c", homeScore: 0, awayScore: 2 },
      { status: "completed", homeTeamId: "c", awayTeamId: "a", homeScore: 1, awayScore: 1 },
    ], [
      { teamId: "a", registrationId: "ra", clubName: "Club A" },
      { teamId: "b", registrationId: "rb", clubName: "Club B" },
      { teamId: "c", registrationId: "rc", clubName: "Club C" },
    ]);

    expect(standings[0].clubName).toBe("Club A");
    expect(standings[0]).toMatchObject({ played: 2, won: 1, drawn: 1, lost: 0, goalsFor: 4, goalsAgainst: 2, goalDifference: 2, points: 4 });
  });

  it("mengabaikan laga belum completed", () => {
    const standings = calculateStandings([
      { status: "scheduled", homeTeamId: "a", awayTeamId: "b", homeScore: 9, awayScore: 0 },
    ], [
      { teamId: "a", registrationId: "ra", clubName: "A" },
      { teamId: "b", registrationId: "rb", clubName: "B" },
    ]);
    expect(standings.map((row) => row.played)).toEqual([0, 0]);
  });
});

describe("aggregatePlayerMatchStats", () => {
  it("menghitung caps, menit, gol, assist, dan kartu", () => {
    const stats = aggregatePlayerMatchStats("p1", [
      { playerId: "p1", matchId: "m1", lineupType: "starter", checkedIn: true },
      { playerId: "p1", matchId: "m2", lineupType: "substitute", checkedIn: true },
    ], [
      { matchId: "m1", playerId: "p1", eventType: "goal", minute: 20 },
      { matchId: "m1", playerId: "p2", assistedByPlayerId: "p1", eventType: "goal", minute: 30 },
      { matchId: "m1", playerId: "p1", eventType: "yellow_card", minute: 40 },
      { matchId: "m1", playerId: "p1", eventType: "substitution", subInPlayerId: "p2", minute: 70 },
      { matchId: "m2", playerId: "p2", subInPlayerId: "p1", eventType: "substitution", minute: 55 },
    ]);

    expect(stats).toEqual({ caps: 2, minutesPlayed: 55, goals: 1, assists: 1, yellowCards: 1, redCards: 0 });
  });

  it("tidak menghitung cadangan yang tidak masuk lapangan sebagai cap", () => {
    const stats = aggregatePlayerMatchStats("p1", [
      { playerId: "p1", matchId: "m1", lineupType: "substitute", checkedIn: true },
    ], []);
    expect(stats.caps).toBe(0);
  });
});

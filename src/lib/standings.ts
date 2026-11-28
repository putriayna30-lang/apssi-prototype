export type StandingMatch = {
  status: "scheduled" | "in_progress" | "completed";
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
};

export type StandingTeam = {
  teamId: string;
  registrationId: string;
  clubName: string;
};

export type StandingRow = StandingTeam & {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
};

export function calculateStandings(matches: StandingMatch[], teams: StandingTeam[]): StandingRow[] {
  const rows = new Map(teams.map((team) => [team.teamId, {
    ...team,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    goalDifference: 0,
    points: 0,
  } satisfies StandingRow]));

  for (const match of matches) {
    if (match.status !== "completed") continue;
    const home = rows.get(match.homeTeamId);
    const away = rows.get(match.awayTeamId);
    if (!home || !away) continue;

    home.played += 1;
    away.played += 1;
    home.goalsFor += match.homeScore;
    home.goalsAgainst += match.awayScore;
    away.goalsFor += match.awayScore;
    away.goalsAgainst += match.homeScore;

    if (match.homeScore > match.awayScore) {
      home.won += 1;
      home.points += 3;
      away.lost += 1;
    } else if (match.homeScore < match.awayScore) {
      away.won += 1;
      away.points += 3;
      home.lost += 1;
    } else {
      home.drawn += 1;
      away.drawn += 1;
      home.points += 1;
      away.points += 1;
    }
  }

  return [...rows.values()].map((row) => ({
    ...row,
    goalDifference: row.goalsFor - row.goalsAgainst,
  })).sort((a, b) =>
    b.points - a.points
    || b.goalDifference - a.goalDifference
    || b.goalsFor - a.goalsFor
    || a.clubName.localeCompare(b.clubName),
  );
}

export type PlayerLineup = {
  playerId: string;
  matchId: string;
  lineupType: "starter" | "substitute";
  checkedIn: boolean;
};

export type PlayerMatchEvent = {
  matchId: string;
  playerId?: string | null;
  assistedByPlayerId?: string | null;
  subInPlayerId?: string | null;
  eventType: "goal" | "own_goal" | "penalty_goal" | "yellow_card" | "red_card" | "substitution";
  minute: number;
};

export function aggregatePlayerMatchStats(playerId: string, lineups: PlayerLineup[], events: PlayerMatchEvent[]) {
  let caps = 0;
  let minutesPlayed = 0;

  for (const lineup of lineups.filter((row) => row.playerId === playerId && row.checkedIn)) {
    const substitutions = events.filter((event) => event.matchId === lineup.matchId && event.eventType === "substitution");
    const subOut = substitutions.find((event) => event.playerId === playerId)?.minute;
    const subIn = substitutions.find((event) => event.subInPlayerId === playerId)?.minute;

    if (lineup.lineupType === "starter") {
      caps += 1;
      minutesPlayed += Math.max(0, 90 - (subOut ?? 90));
    } else if (subIn !== undefined) {
      caps += 1;
      minutesPlayed += Math.max(0, 90 - subIn);
    }
  }

  const playerEvents = events.filter((event) => event.playerId === playerId);
  return {
    caps,
    minutesPlayed,
    goals: playerEvents.filter((event) => event.eventType === "goal" || event.eventType === "penalty_goal").length,
    assists: events.filter((event) => event.assistedByPlayerId === playerId).length,
    yellowCards: playerEvents.filter((event) => event.eventType === "yellow_card").length,
    redCards: playerEvents.filter((event) => event.eventType === "red_card").length,
  };
}

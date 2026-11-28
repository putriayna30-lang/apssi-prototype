export type MatchEvent = {
  eventType: "goal" | "own_goal" | "penalty_goal" | "yellow_card" | "red_card" | "substitution";
  teamId: string;
  teamSide?: "home" | "away";
  minute: number;
};

export type LineupPlayer = {
  playerId: string;
  lineupType: "starter" | "substitute";
  checkedIn: boolean;
};

export type MatchEventInput = {
  eventType: MatchEvent["eventType"];
  teamId: string;
  playerId?: string | null;
  assistedByPlayerId?: string | null;
  subInPlayerId?: string | null;
  minute: number;
};

export function calculateMatchScore(events: MatchEvent[], homeTeamId: string, awayTeamId: string) {
  let home = 0;
  let away = 0;

  for (const event of events) {
    if (!["goal", "penalty_goal", "own_goal"].includes(event.eventType)) continue;

    if (event.eventType === "own_goal") {
      if (event.teamId === homeTeamId) away += 1;
      else if (event.teamId === awayTeamId) home += 1;
    } else if (event.teamId === homeTeamId) {
      home += 1;
    } else if (event.teamId === awayTeamId) {
      away += 1;
    }
  }

  return { home, away };
}

export function validateEventInput(event: MatchEventInput, lineup: LineupPlayer[]) {
  const errors: string[] = [];

  if (!Number.isInteger(event.minute) || event.minute < 0 || event.minute > 180) {
    errors.push("Menit pertandingan harus antara 0 dan 180");
  }

  if (event.eventType === "own_goal") {
    return { valid: errors.length === 0, errors };
  }

  if (event.playerId) {
    const player = lineup.find((row) => row.playerId === event.playerId);
    if (!player) errors.push("Pemain tidak terdapat pada DSP pertandingan");
    else if (!player.checkedIn) errors.push("Pemain belum check-in");
  } else {
    errors.push("Pemain event wajib dipilih");
  }

  if (event.assistedByPlayerId) {
    const assist = lineup.find((row) => row.playerId === event.assistedByPlayerId);
    if (!assist) errors.push("Pemain assist tidak terdapat pada DSP pertandingan");
    else if (!assist.checkedIn) errors.push("Pemain assist belum check-in");
  }

  if (event.eventType === "substitution") {
    const playerOut = lineup.find((row) => row.playerId === event.playerId);
    if (!playerOut || playerOut.lineupType !== "starter") {
      errors.push("Pemain yang diganti harus berada pada lineup starter aktif");
    }
    if (!event.subInPlayerId) {
      errors.push("Pemain pengganti wajib dipilih");
    } else {
      const playerIn = lineup.find((row) => row.playerId === event.subInPlayerId);
      if (!playerIn || playerIn.lineupType !== "substitute") {
        errors.push("Pemain masuk harus berasal dari cadangan DSP");
      } else if (!playerIn.checkedIn) {
        errors.push("Pemain masuk belum check-in");
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

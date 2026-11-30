export type MatchCardEvent = {
  matchId: string;
  eventType: "yellow_card" | "red_card";
};

export type MatchCardHistory = {
  matchId: string;
  cards: MatchCardEvent["eventType"][];
};

export function calculateCardAccumulation(events: MatchCardEvent[]) {
  return events.reduce((result, event) => {
    if (event.eventType === "yellow_card") result.yellow += 1;
    if (event.eventType === "red_card") result.red += 1;
    return result;
  }, { yellow: 0, red: 0 });
}

export function isPlayerSuspended(history: MatchCardHistory[], currentMatchIndex: number) {
  let yellow = 0;
  let suspendedMatches = 0;

  for (let index = 0; index < Math.min(currentMatchIndex, history.length); index += 1) {
    if (suspendedMatches > 0) {
      suspendedMatches -= 1;
      continue;
    }

    const cards = history[index]?.cards ?? [];
    if (cards.includes("red_card")) {
      yellow = 0;
      suspendedMatches = 1;
      continue;
    }

    const yellowCount = cards.filter((card) => card === "yellow_card").length;
    yellow += yellowCount;
    if (yellow >= 2) {
      yellow = 0;
      suspendedMatches = 1;
    }
  }

  return suspendedMatches > 0;
}

export function generateCertificateNumber(tournamentSlug: string, footballId: string) {
  const tournamentCode = tournamentSlug
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toUpperCase();
  const playerCode = footballId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toUpperCase();
  return `CERT-${tournamentCode}-${playerCode}`;
}

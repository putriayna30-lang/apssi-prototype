export type LineupEntry = {
  playerId: string;
  lineupType: "starter" | "substitute";
  jerseyNumber: number;
  isCaptain: boolean;
};

export function validateLineup(entries: LineupEntry[], maxStarter = 11) {
  const jerseyNumbers = entries.map((entry) => entry.jerseyNumber);
  const errors: string[] = [];
  const duplicateNumbers = [...new Set(jerseyNumbers.filter((number, index) => jerseyNumbers.indexOf(number) !== index))];
  if (duplicateNumbers.length) {
    errors.push(`Nomor punggung duplikat: ${duplicateNumbers.join(", ")}`);
  }

  const starterCount = entries.filter((entry) => entry.lineupType === "starter").length;
  if (starterCount > maxStarter) {
    errors.push(`Starter maksimal ${maxStarter} pemain`);
  }

  const captainCount = entries.filter((entry) => entry.isCaptain).length;
  if (captainCount > 1) {
    errors.push("Hanya satu kapten yang boleh ditetapkan");
  }

  return { valid: errors.length === 0, errors, starterCount };
}

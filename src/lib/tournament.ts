export type TournamentScreeningStatus = "eligible" | "overage" | "unverified";

export function calculateTournamentScreeningStatus({
  birthYear,
  clubVerified,
  minBirthYear,
  maxBirthYear,
}: {
  birthYear: number | null;
  clubVerified: boolean;
  minBirthYear: number;
  maxBirthYear: number;
}): TournamentScreeningStatus {
  if (!clubVerified || birthYear === null || birthYear > maxBirthYear) return "unverified";
  if (birthYear < minBirthYear) return "overage";
  return "eligible";
}
export type MatchEvaluation = {
  techniqueRating?: number | null;
  tacticsRating?: number | null;
  physicalRating?: number | null;
  mentalRating?: number | null;
};

const clampRating = (value: number | null | undefined) =>
  typeof value === "number" && value >= 1 && value <= 100 ? value : null;

export function calculateMatchRatingAverage(evaluation: MatchEvaluation) {
  const values = [
    clampRating(evaluation.techniqueRating),
    clampRating(evaluation.tacticsRating),
    clampRating(evaluation.physicalRating),
    clampRating(evaluation.mentalRating),
  ].filter((value): value is number => value !== null);

  if (!values.length) return null;
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}

export function aggregatePlayerMatchScores(evaluations: MatchEvaluation[]) {
  const pillars = ["technique", "tactics", "physical", "mental"] as const;
  const result: Record<string, number | null> = {};

  for (const pillar of pillars) {
    const key = `${pillar}Rating` as keyof MatchEvaluation;
    const values = evaluations
      .map((evaluation) => clampRating(evaluation[key] as number | null | undefined))
      .filter((value): value is number => value !== null);
    result[pillar] = values.length
      ? Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10
      : null;
  }

  return result as {
    technique: number | null;
    tactics: number | null;
    physical: number | null;
    mental: number | null;
  };
}

export type TournamentBracketMatch = {
  stage?: string | null;
  group_name?: string | null;
  round_number?: number | null;
  match_order?: number | null;
};

export const tournamentStageOrder = [
  "round_of_32",
  "round_of_16",
  "quarter_final",
  "semi_final",
  "final",
  "third_place",
] as const;

export const tournamentStageLabels: Record<string, string> = {
  round_of_32: "32 Besar",
  round_of_16: "16 Besar",
  quarter_final: "Perempat Final",
  semi_final: "Semi Final",
  final: "Final",
  third_place: "Perebutan Juara 3",
  group: "Fase Grup",
  swiss_round: "Babak Swiss",
};

export function groupMatchesByStage<T extends TournamentBracketMatch>(
  matches: T[],
): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const match of matches) {
    if (!match.stage) continue;
    const stageMatches = grouped.get(match.stage) ?? [];
    stageMatches.push(match);
    grouped.set(match.stage, stageMatches);
  }

  const orderedStages = [
    ...tournamentStageOrder.filter((stage) => grouped.has(stage)),
    ...[...grouped.keys()]
      .filter((stage) => !tournamentStageOrder.includes(stage as (typeof tournamentStageOrder)[number]))
      .sort(),
  ];
  return new Map(orderedStages.map((stage) => [stage, grouped.get(stage)!]));
}

export function groupMatchesByGroup<T extends TournamentBracketMatch>(
  matches: T[],
): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const match of matches) {
    if (!match.group_name) continue;
    const groupMatches = grouped.get(match.group_name) ?? [];
    groupMatches.push(match);
    grouped.set(match.group_name, groupMatches);
  }
  return new Map([...grouped.entries()].sort(([left], [right]) => left.localeCompare(right, "id")));
}

export function groupMatchesByRound<T extends TournamentBracketMatch>(
  matches: T[],
): Map<number, T[]> {
  const grouped = new Map<number, T[]>();
  for (const match of matches) {
    if (match.round_number == null) continue;
    const roundMatches = grouped.get(match.round_number) ?? [];
    roundMatches.push(match);
    grouped.set(match.round_number, roundMatches);
  }
  return new Map([...grouped.entries()].sort(([left], [right]) => left - right));
}
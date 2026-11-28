export type JourneyEvent = {
  at: string;
  kind: "join" | "training" | "match" | "assessment" | "plan";
  title: string;
  detail: string;
};

/** Merge record events newest first; ties keep input order. */
export function buildJourney(events: JourneyEvent[]): JourneyEvent[] {
  return events
    .map((e, i) => ({ e, i }))
    .sort((a, b) => Date.parse(b.e.at) - Date.parse(a.e.at) || a.i - b.i)
    .map(({ e }) => e);
}

/** Share of club sessions that already started which the player attended; null when none have started. */
export function attendanceRate(
  sessions: { id: string; starts_at: string }[],
  attendedIds: Set<string>,
  now = new Date(),
): number | null {
  const past = sessions.filter((s) => Date.parse(s.starts_at) <= now.getTime());
  if (past.length === 0) return null;
  const hit = past.filter((s) => attendedIds.has(s.id)).length;
  return Math.round((hit / past.length) * 100);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

import { describe, expect, it } from "vitest";
import { attendanceRate, buildJourney } from "@/lib/player-record";

describe("attendanceRate", () => {
  const now = new Date("2026-11-28T00:00:00Z");
  const sessions = [
    { id: "a", starts_at: "2026-11-01T09:00:00Z" },
    { id: "b", starts_at: "2026-11-08T09:00:00Z" },
    { id: "c", starts_at: "2027-01-01T09:00:00Z" },
  ];
  it("counts only sessions that already started", () => {
    expect(attendanceRate(sessions, new Set(["a"]), now)).toBe(50);
  });
  it("is null when no session has started", () => {
    expect(attendanceRate([sessions[2]!], new Set(), now)).toBeNull();
  });
});

describe("buildJourney", () => {
  it("orders events newest first", () => {
    const out = buildJourney([
      { at: "2026-01-01T00:00:00Z", kind: "join", title: "old", detail: "" },
      { at: "2026-06-01T00:00:00Z", kind: "match", title: "new", detail: "" },
    ]);
    expect(out.map((e) => e.title)).toEqual(["new", "old"]);
  });
});

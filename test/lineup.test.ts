import { describe, expect, it } from "vitest";
import { validateLineup } from "../src/lib/lineup";

describe("validateLineup", () => {
  it("menolak nomor punggung duplikat", () => {
    const result = validateLineup([
      { playerId: "a", lineupType: "starter", jerseyNumber: 7, isCaptain: false },
      { playerId: "b", lineupType: "starter", jerseyNumber: 7, isCaptain: true },
    ]);

    expect(result.valid).toBe(false);
    expect(result.errors.join(" ")).toContain("duplikat");
  });

  it("menolak lebih dari batas starter", () => {
    const entries = Array.from({ length: 12 }, (_, index) => ({
      playerId: String(index),
      lineupType: "starter" as const,
      jerseyNumber: index + 1,
      isCaptain: index === 0,
    }));

    const result = validateLineup(entries, 11);

    expect(result.valid).toBe(false);
    expect(result.errors.join(" ")).toContain("maksimal 11");
  });

  it("menerima line-up valid", () => {
    const result = validateLineup([
      { playerId: "a", lineupType: "starter", jerseyNumber: 1, isCaptain: true },
      { playerId: "b", lineupType: "substitute", jerseyNumber: 12, isCaptain: false },
    ]);

    expect(result.valid).toBe(true);
  });
});

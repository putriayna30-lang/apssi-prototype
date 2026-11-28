import { describe, expect, it } from "vitest";
import { aggregatePlayerMatchScores, calculateMatchRatingAverage } from "../src/lib/match-evaluation";

describe("calculateMatchRatingAverage", () => {
  it("menghitung rata-rata empat pilar", () => {
    expect(calculateMatchRatingAverage({
      techniqueRating: 80,
      tacticsRating: 70,
      physicalRating: 90,
      mentalRating: 60,
    })).toBe(75);
  });

  it("mengabaikan pilar kosong", () => {
    expect(calculateMatchRatingAverage({ techniqueRating: 82, mentalRating: null })).toBe(82);
  });

  it("menolak nilai di luar batas", () => {
    expect(calculateMatchRatingAverage({ techniqueRating: 101, tacticsRating: 0 })).toBeNull();
  });
});

describe("aggregatePlayerMatchScores", () => {
  it("menghitung tren rata-rata setiap pilar", () => {
    expect(aggregatePlayerMatchScores([
      { techniqueRating: 80, tacticsRating: 70, physicalRating: 60, mentalRating: 50 },
      { techniqueRating: 90, tacticsRating: 80, physicalRating: 70, mentalRating: 60 },
    ])).toEqual({ technique: 85, tactics: 75, physical: 65, mental: 55 });
  });

  it("mengembalikan null untuk pilar tanpa histori", () => {
    expect(aggregatePlayerMatchScores([{ techniqueRating: null }])).toEqual({
      technique: null,
      tactics: null,
      physical: null,
      mental: null,
    });
  });
});

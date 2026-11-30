import { describe, expect, it } from "vitest";
import { calculateTournamentScreeningStatus, isTournamentSanctioned } from "@/lib/tournament";

describe("tournament age screening", () => {
  const category = { minBirthYear: 2015, maxBirthYear: 2017 };

  it("marks an age inside the category range eligible", () => {
    expect(
      calculateTournamentScreeningStatus({ birthYear: 2016, clubVerified: true, ...category }),
    ).toBe("eligible");
  });

  it("marks a birth year older than the category range overage", () => {
    expect(
      calculateTournamentScreeningStatus({ birthYear: 2014, clubVerified: true, ...category }),
    ).toBe("overage");
  });

  it("requires verification when the club or birth year is unverified", () => {
    expect(
      calculateTournamentScreeningStatus({ birthYear: 2016, clubVerified: false, ...category }),
    ).toBe("unverified");
    expect(
      calculateTournamentScreeningStatus({ birthYear: null, clubVerified: true, ...category }),
    ).toBe("unverified");
  });

  it("holds a newer birth year for eligibility review", () => {
    expect(
      calculateTournamentScreeningStatus({ birthYear: 2018, clubVerified: true, ...category }),
    ).toBe("unverified");
  });
});

describe("tournament sanction status", () => {
  it("only treats approved sanctions as sanctioned", () => {
    expect(isTournamentSanctioned("approved")).toBe(true);
    expect(isTournamentSanctioned("submitted")).toBe(false);
    expect(isTournamentSanctioned()).toBe(false);
  });
});
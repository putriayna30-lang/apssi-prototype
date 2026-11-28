import { describe, expect, it } from "vitest";
import { calculateCardAccumulation, generateCertificateNumber, isPlayerSuspended } from "../src/lib/discipline";

describe("calculateCardAccumulation", () => {
  it("mengakumulasikan kartu kuning dan merah", () => {
    expect(calculateCardAccumulation([
      { matchId: "m1", eventType: "yellow_card" },
      { matchId: "m1", eventType: "yellow_card" },
      { matchId: "m2", eventType: "red_card" },
    ])).toEqual({ yellow: 2, red: 1 });
  });
});

describe("isPlayerSuspended", () => {
  it("mensuspensi setelah dua kuning dari laga berbeda", () => {
    expect(isPlayerSuspended([
      { matchId: "m1", cards: ["yellow_card"] },
      { matchId: "m2", cards: ["yellow_card"] },
    ], 2)).toBe(true);
  });

  it("mensuspensi langsung setelah kartu merah", () => {
    expect(isPlayerSuspended([
      { matchId: "m1", cards: ["red_card"] },
    ], 1)).toBe(true);
  });

  it("reset sanksi setelah satu laga hukuman", () => {
    expect(isPlayerSuspended([
      { matchId: "m1", cards: ["red_card"] },
      { matchId: "m2", cards: [] },
    ], 2)).toBe(false);
  });
});

describe("generateCertificateNumber", () => {
  it("menghasilkan format kode sertifikat standar", () => {
    expect(generateCertificateNumber("Makassar Youth Cup 2027", "IDN-FB-2016-000123")).toBe("CERT-MAKASSAR-YOUTH-CUP-2027-IDNFB201");
  });
});

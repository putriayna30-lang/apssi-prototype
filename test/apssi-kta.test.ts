import { describe, expect, it } from "vitest";
import { sampleApssiKta, toApssiKta } from "../src/lib/apssi-kta";

describe("KTA membership data", () => {
  it("does not invent a membership number for an unissued card", () => {
    const card = toApssiKta({ id: "1", coach_user_id: "coach-1", chapter_id: "mks", kta_number: null, full_name: "Pelatih Uji", registration_status: "pending", license_level: null, license_status: null }, "APSSI Kota Makassar");
    expect(card.number).toBeNull();
    expect(card.status).toBe("pending");
    expect(card.sample).toBe(false);
  });
  it("keeps disciplinary membership status instead of showing a suspended coach as registered", () => {
    const card = toApssiKta({ id: "1", coach_user_id: "coach-1", chapter_id: "mks", kta_number: "KTA-001", full_name: "Pelatih Uji", registration_status: "suspended", license_level: "AFC_B", license_status: "verified" }, "APSSI Kota Makassar");
    expect(card.status).toBe("suspended");
    expect(card.number).toBe("KTA-001");
    expect(card.license).toBe("AFC B");
  });
  it("marks the design fixture as a sample", () => {
    expect(sampleApssiKta.sample).toBe(true);
  });
});
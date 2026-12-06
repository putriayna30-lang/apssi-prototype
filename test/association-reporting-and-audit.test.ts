import { beforeEach, describe, expect, it, vi } from "vitest";

const supabaseMock = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  auth: { getUser: vi.fn() },
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: supabaseMock }));

import {
  ASSOCIATION_AUDIT_QUERY_KEY,
  fetchAssociationAuditLogs,
  fetchGrassrootsTalentSummary,
  filterAssociationAuditLogs,
  type AssociationAuditLog,
} from "../src/lib/association";
import {
  exportActiveSanctionsCsv,
  exportClubsDirectoryCsv,
  exportRefereesDirectoryCsv,
  exportTournamentsMonitoringCsv,
} from "../src/lib/export-reports";

describe("association reporting and audit phase 3", () => {
  beforeEach(() => vi.clearAllMocks());

  it("creates CSV with UTF-8 BOM and escapes commas, quotes, and newlines", () => {
    const csv = exportClubsDirectoryCsv([{
      id: "club-1",
      name: 'SSB "Garuda", Utama',
      city: "Makassar\nSulawesi Selatan",
      registration_number: "REG,001",
      contact_name: "Admin Utama",
      contact_phone: "0812",
      logo_url: null,
      legal_status: "verified",
    }]);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"SSB ""Garuda"", Utama"');
    expect(csv).toContain('"Makassar Sulawesi Selatan"');
  });

  it("exports referee, tournament, and sanction reports", () => {
    expect(exportRefereesDirectoryCsv([{
      referee_user_id: "ref-1",
      referee_name: "Wasit, Utama",
      referee_id_code: "WR-001",
      license_level: "C1_NATIONAL",
      region: "Makassar",
      expiry_date: "2027-12-31",
    }])).toContain("WR-001");

    expect(exportTournamentsMonitoringCsv([{
      name: "Liga " + "Rumaja",
      status: "ongoing",
      start_date: "2026-12-01",
      end_date: "2026-12-31",
      sanction_status: "approved",
      sanction_number: "SK-001",
      referee_assignment_authority: "association",
    }])).toContain("SK-001");

    expect(exportActiveSanctionsCsv([{
      id: "s-1", target_type: "club", target_id: "c-1", target_name: "SSB A",
      issuer_org: "association_komdis", violation_category: "kekerasan_etika",
      sanction_type: "skorsing_sementa", sk_decision_number: "SK-D-001",
      start_date: "2026-12-01", end_date: "2027-01-01", status: "active",
      reason: "Insiden resmi", revoke_reason: null, created_by: "u-1",
      created_at: "2026-12-01", updated_at: "2026-12-01",
    } as any])).toContain("SK-D-001");
  });

  it("filters audit logs by category and handles empty results", () => {
    const logs: AssociationAuditLog[] = [
      { id: "1", actor_user_id: "a", action_type: "verify_club", target_type: "club", target_id: "c", target_name: "SSB A", notes: null, metadata: {}, created_at: "2026-12-06T10:00:00Z" },
      { id: "2", actor_user_id: "a", action_type: "sanction_issued", target_type: "coach", target_id: "co", target_name: "Pelatih A", notes: "SK", metadata: {}, created_at: "2026-12-06T11:00:00Z" },
      { id: "3", actor_user_id: "a", action_type: "referee_assigned", target_type: "match", target_id: "m", target_name: "Wasit A", notes: null, metadata: {}, created_at: "2026-12-06T12:00:00Z" },
    ];

    expect(filterAssociationAuditLogs(logs, "club").map((log) => log.id)).toEqual(["1"]);
    expect(filterAssociationAuditLogs(logs, "sanction").map((log) => log.id)).toEqual(["2"]);
    expect(filterAssociationAuditLogs([], "all")).toEqual([]);
  });

  it("fetches empty audit logs safely and exposes the audit invalidation key", async () => {
    const maybeSingle = vi.fn();
    const limit = vi.fn().mockResolvedValue({ data: [], error: null });
    const order = vi.fn().mockReturnValue({ limit });
    supabaseMock.from.mockReturnValue({ select: vi.fn().mockReturnValue({ order }) });

    await expect(fetchAssociationAuditLogs()).resolves.toEqual([]);
    expect(maybeSingle).not.toHaveBeenCalled();
    expect(ASSOCIATION_AUDIT_QUERY_KEY).toEqual(["association-audit-logs"]);
  });

  it("returns grassroots talent summaries without PII or passport/contact fields", async () => {
    supabaseMock.rpc.mockResolvedValue({
      data: {
        age_distribution: [{ category: "U-10", total_players: 12 }],
        active_competition_players: 8,
        top_talents: [{
          player_name: "Pemain A",
          category: "U-12",
          club_name: "SSB A",
          caps: 4,
          minutes_played: 360,
          average_rating: 8.2,
        }],
      },
      error: null,
    });

    const summary = await fetchGrassrootsTalentSummary();
    expect(supabaseMock.rpc).toHaveBeenCalledWith("fetch_grassroots_talent_summary");
    const serialized = JSON.stringify(summary);
    expect(serialized).not.toMatch(/passport|nik|phone|contact|address|token/i);
    expect(summary.top_talents[0]).toMatchObject({ player_name: "Pemain A", club_name: "SSB A", caps: 4 });
  });
});

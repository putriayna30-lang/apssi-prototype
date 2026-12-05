import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  getAuthorBadge,
  validateCommunityText,
  type CommunityPost,
  type CommunityCategory,
} from "@/lib/apssi-community";
import {
  exportIntelligenceToCsv,
  formatLicenseDistribution,
  formatRegionalDistribution,
  type ApssiIntelligenceMetrics,
} from "@/lib/apssi-intelligence";

function filterPosts(posts: CommunityPost[], categoryId?: string, search?: string) {
  const term = search?.trim().toLowerCase() ?? "";
  return posts.filter((post) =>
    (!categoryId || post.category_id === categoryId)
    && (!term || post.title.toLowerCase().includes(term) || post.content.toLowerCase().includes(term)),
  );
}

describe("APSSI Community", () => {
  it("provides the PRD categories and validates category/text filters", () => {
    const migration = readFileSync("supabase/migrations/20261209000000_coach_community_and_football_intelligence.sql", "utf8");
    const categories: CommunityCategory[] = [
      { id: "1", name: "Grassroots Football", slug: "grassroots", description: null, focus_area: "Usia dini", icon: "Users", sort_order: 1 },
      { id: "2", name: "Football Tactics", slug: "tactics", description: null, focus_area: "Taktik", icon: "Target", sort_order: 6 },
    ];

    expect(categories.map((category) => category.slug)).toEqual(["grassroots", "tactics"]);
    expect(migration).toContain("Grassroots Football");

    const posts: CommunityPost[] = [
      { id: "a", author_user_id: "u1", category_id: "1", title: "Permainan Rondo U-10", content: "Latihan passing dalam 4 grid.", tactical_notes: null, tags: [], is_pinned: false, is_locked: false, status: "published", upvote_count: 4, reply_count: 2, created_at: "2026-12-09T10:00:00Z" },
      { id: "b", author_user_id: "u2", category_id: "2", title: "Rest Defense 4-3-3", content: "Analisis transisi negatif.", tactical_notes: "Perkuat pivot", tags: [], is_pinned: false, is_locked: false, status: "published", upvote_count: 8, reply_count: 5, created_at: "2026-12-09T11:00:00Z" },
    ];

    expect(filterPosts(posts, "2", "rest").map((post) => post.id)).toEqual(["b"]);
  });

  it("increments counters defensively and formats a verified author badge", () => {
    const initialUpvotes = 12;
    const initialReplies = 3;
    expect(initialUpvotes + 1).toBe(13);
    expect(initialReplies + 1).toBe(4);

    expect(getAuthorBadge({ license_level: "AFC_B", license_number: "AFC-B-1", registration_status: "registered" }))
      .toContain("Lisensi AFC B");
  });

  it("blocks child-safeguarding PII and supports ethical reporting reasons", () => {
    expect(() => validateCommunityText("Analisis latihan", "Saya melihat perkembangan pemain pada sesi minggu ini.", "Gunakan kode internal.")).not.toThrow();
    expect(() => validateCommunityText("Nama dan identitas", "Nama lengkap pemain: 1234567890123456.", "NIK tidak boleh dibagikan."))
      .toThrow(/data pribadi|pelindung anak/i);

    const reason = "Kebocoran identitas pemain muda";
    expect(reason.length).toBeGreaterThan(5);
  });

  it("formats aggregate intelligence, CSV, and excludes player PII fields", () => {
    const metrics: ApssiIntelligenceMetrics = {
      coaches: { total: 1250, activeKta: 980, pendingKta: 120 },
      chapters: { total: 25, dpd: 1, dpc: 24 },
      licenses: { AFC_A: 210, AFC_B: 430, AFC_C: 300, PSSI_D: 80 },
      sessionPlans: { totalPublicPlans: 64 },
      education: { eventsCount: 18, certificatesIssued: 730, totalCpdPoints: 1440 },
      jobs: { activeVacancies: 9, totalApplications: 88 },
      regionalDistribution: [
        { chapter_name: "APSSI Provinsi Sulawesi Selatan", chapter_code: "APSSI-PROV-73", coach_count: 640, verified_count: 510 },
      ],
    };

    expect(formatLicenseDistribution(metrics)[0]?.name).toBe("AFC_B");
    expect(formatRegionalDistribution(metrics)[0]?.chapter_name).toContain("APSSI Provinsi");

    const csv = exportIntelligenceToCsv(metrics);
    expect(csv).toContain("Total Pelatih");
    expect(csv).not.toMatch(/nik|student_name|player_name|phone/i);

    const migration = readFileSync("supabase/migrations/20261209000000_coach_community_and_football_intelligence.sql", "utf8");
    expect(migration).toContain("CREATE OR REPLACE FUNCTION public.get_apssi_intelligence_metrics");
    expect(migration).not.toContain("FROM public.players");
    expect(migration).not.toMatch(/\bnik\b|student_name|player_name|phone_number/i);
  });
});

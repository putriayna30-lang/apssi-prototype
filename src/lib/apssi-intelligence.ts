export type ApssiIntelligenceMetrics = {
  coaches: { total: number; activeKta: number; pendingKta: number };
  chapters: { total: number; dpd: number; dpc: number };
  licenses: Record<string, number>;
  sessionPlans: { totalPublicPlans: number };
  education: { eventsCount: number; certificatesIssued: number; totalCpdPoints: number };
  jobs: { activeVacancies: number; totalApplications: number };
  regionalDistribution: Array<{ chapter_name: string; chapter_code: string; coach_count: number; verified_count: number }>;
};

export async function fetchIntelligenceMetrics(supabaseClient: any, chapterId?: string): Promise<ApssiIntelligenceMetrics> {
  const { data, error } = await supabaseClient.rpc("get_apssi_intelligence_metrics", {
    p_chapter_id: chapterId ?? null,
  });
  if (error) throw error;
  if (!data) throw new Error("Data intelijen tidak tersedia.");
  return data as ApssiIntelligenceMetrics;
}

export function formatLicenseDistribution(metrics: ApssiIntelligenceMetrics) {
  const total = Object.values(metrics.licenses).reduce((sum, count) => sum + Number(count), 0);
  return Object.entries(metrics.licenses)
    .filter(([name]) => name !== "Belum Terdata" && name !== "Unlicensed")
    .map(([name, count]) => ({
      name,
      count: Number(count),
      percent: total ? Math.round((Number(count) / total) * 100) : 0,
    }))
    .sort((left, right) => right.count - left.count);
}

export function formatRegionalDistribution(metrics: ApssiIntelligenceMetrics) {
  return [...metrics.regionalDistribution]
    .sort((left, right) => right.coach_count - left.coach_count)
    .slice(0, 10);
}

export function exportIntelligenceToCsv(metrics: ApssiIntelligenceMetrics) {
  const rows: string[][] = [
    ["Metric", "Value"],
    ["Total Pelatih", String(metrics.coaches.total)],
    ["KTA Aktif", String(metrics.coaches.activeKta)],
    ["KTA Menunggu", String(metrics.coaches.pendingKta)],
    ["DPD", String(metrics.chapters.dpd)],
    ["DPC", String(metrics.chapters.dpc)],
    ["Materi Publik", String(metrics.sessionPlans.totalPublicPlans)],
    ["Event", String(metrics.education.eventsCount)],
    ["Sertifikat", String(metrics.education.certificatesIssued)],
    ["Poin CPD", String(metrics.education.totalCpdPoints)],
    ["Lowongan Aktif", String(metrics.jobs.activeVacancies)],
    ["Lamaran", String(metrics.jobs.totalApplications)],
    [],
    ["Lisensi", "Jumlah"],
    ...Object.entries(metrics.licenses).map(([license, count]) => [license, String(count)]),
    [],
    ["Wilayah", "Kode", "Pelatih Terdaftar", "Terverifikasi"],
    ...formatRegionalDistribution(metrics).map((row) => [row.chapter_name, row.chapter_code, String(row.coach_count), String(row.verified_count)]),
  ];

  return rows
    .map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(','))
    .join('\n');
}

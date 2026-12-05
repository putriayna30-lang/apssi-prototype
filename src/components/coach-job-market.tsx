import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BriefcaseBusiness, CalendarDays, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Btn, Panel, Pill, SectionTitle } from "@/components/kit";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  applyCoachJob,
  buildCoachApplicationSnapshot,
  filterCoachJobPostings,
  checkCoachJobEligibility,
  fetchActiveJobPostings,
  fetchCoachMyApplications,
  type JobFilter,
  type JobPosting,
} from "@/lib/coach-jobs";
import { fetchApssiChapters, fetchCoachFullCV } from "@/lib/apssi";
import { supabase } from "@/integrations/supabase/client";

const applicationLabels = {
  submitted: "Terkirim",
  shortlisted: "Seleksi Berkas",
  interview: "Wawancara",
  accepted: "Diterima",
  rejected: "Ditolak",
  withdrawn: "Ditarik",
} as const;

export function CoachJobMarket() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"jobs" | "applications">("jobs");
  const [selectedJob, setSelectedJob] = useState<JobPosting | null>(null);
  const [coverLetter, setCoverLetter] = useState("");
  const [portfolio, setPortfolio] = useState("");
  const [filter, setFilter] = useState<JobFilter>({});

  const eligibilityQ = useQuery({
    queryKey: ["coach-job-eligibility"],
    queryFn: checkCoachJobEligibility,
  });
  const jobsQ = useQuery({
    queryKey: ["active-coach-job-postings"],
    queryFn: () => fetchActiveJobPostings(),
  });
  const applicationsQ = useQuery({
    queryKey: ["coach-my-job-applications"],
    queryFn: fetchCoachMyApplications,
  });
  const chaptersQ = useQuery({
    queryKey: ["coach-job-market-chapters"],
    queryFn: () => fetchApssiChapters("kab_kota"),
  });
  const cvQ = useQuery({
    queryKey: ["coach-job-application-cv"],
    queryFn: async () => {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error) throw error;
      return user ? fetchCoachFullCV(user.id) : null;
    },
  });

  const applyMutation = useMutation({
    mutationFn: () => {
      if (!selectedJob) throw new Error("Lowongan belum dipilih.");
      return applyCoachJob(selectedJob.id, coverLetter, portfolio);
    },
    onSuccess: async () => {
      toast.success("Lamaran berhasil dikirim.");
      setSelectedJob(null);
      setCoverLetter("");
      setPortfolio("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["coach-my-job-applications"] }),
        queryClient.invalidateQueries({ queryKey: ["active-coach-job-postings"] }),
      ]);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const submitApplication = (event: FormEvent) => {
    event.preventDefault();
    if (!coverLetter.trim()) {
      toast.error("Surat motivasi wajib diisi.");
      return;
    }
    applyMutation.mutate();
  };

  const eligibility = eligibilityQ.data;
  const filteredJobs = filterCoachJobPostings(jobsQ.data ?? [], filter);
  const applicationSnapshot = cvQ.data
    ? buildCoachApplicationSnapshot({
        ktaNumber: cvQ.data.kta_number,
        headline: cvQ.data.headline,
        bio: cvQ.data.bio,
        domicile: cvQ.data.domicile,
        specializations: cvQ.data.specializations,
        targetAgeGroups: cvQ.data.target_age_groups,
        verifiedLicenses: cvQ.data.verified_licenses,
        experiences: cvQ.data.experiences,
        achievements: cvQ.data.achievements,
      })
    : null;

  return (
    <section className="mt-6" aria-label="Bursa kerja pelatih">
      <SectionTitle eyebrow="Rekrutmen pelatih" title="Bursa Kerja APSSI" />
      <div className="mb-4 flex gap-2" role="tablist">
        <Btn
          type="button"
          variant="outline"
          size="sm"
          className={tab === "jobs" ? "border-primary text-primary" : ""}
          onClick={() => setTab("jobs")}
        >
          Bursa Lowongan
        </Btn>
        <Btn
          type="button"
          variant="outline"
          size="sm"
          className={tab === "applications" ? "border-primary text-primary" : ""}
          onClick={() => setTab("applications")}
        >
          Lamaran Saya
        </Btn>
      </div>

      {tab === "jobs" ? (
        eligibilityQ.isPending ? (
          <p className="py-6 text-sm text-muted-foreground">Memeriksa kelayakan KTA…</p>
        ) : jobsQ.isLoading ? (
          <p className="py-6 text-sm text-muted-foreground">Memuat lowongan…</p>
        ) : jobsQ.isError ? (
          <p className="py-6 text-sm text-destructive">Lowongan belum dapat dimuat.</p>
        ) : !jobsQ.data?.length ? (
          <Panel className="py-8 text-center text-sm text-muted-foreground">Belum ada lowongan pelatih aktif.</Panel>
        ) : (
          <>
            <div className="mb-4 grid gap-3 rounded-md border border-border p-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                aria-label="Cari posisi atau lokasi"
                value={filter.query ?? ""}
                onChange={(event) => setFilter((current) => ({ ...current, query: event.target.value }))}
                placeholder="Cari posisi atau lokasi"
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              />
              <select aria-label="Tipe pekerjaan" value={filter.employmentType ?? ""} onChange={(event) => setFilter((current) => ({ ...current, employmentType: (event.target.value || undefined) as JobFilter["employmentType"] }))} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Semua tipe kerja</option>
                <option value="full_time">Penuh waktu</option>
                <option value="part_time">Paruh waktu</option>
                <option value="contract">Kontrak</option>
                <option value="freelance">Lepas</option>
              </select>
              <select aria-label="Lisensi minimum" value={filter.minLicense ?? ""} onChange={(event) => setFilter((current) => ({ ...current, minLicense: event.target.value || undefined }))} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Semua lisensi minimum</option>
                {["GRASSROOTS", "PSSI_D", "AFC_C", "AFC_B", "AFC_A", "AFC_PRO"].map((license) => <option key={license} value={license}>{license.replaceAll("_", " ")}</option>)}
              </select>
              <select aria-label="Kabupaten atau kota APSSI" value={filter.chapterId ?? ""} onChange={(event) => setFilter((current) => ({ ...current, chapterId: event.target.value || undefined }))} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Semua kabupaten/kota APSSI</option>
                {chaptersQ.data?.map((chapter) => <option key={chapter.id} value={chapter.id}>{chapter.city_regency}</option>)}
              </select>
            </div>
            {filteredJobs.length ? (
              <div className="grid gap-3 lg:grid-cols-2">
            {filteredJobs.map((job) => (
              <article key={job.id} className="rounded-lg border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                      <BriefcaseBusiness className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="font-bold">{job.title}</h3>
                      <p className="mt-1 text-sm text-muted-foreground">{job.location_details || "Lokasi latihan belum ditentukan"}</p>
                    </div>
                  </div>
                  <Pill tone="pitch">{job.employment_type.replaceAll("_", " ")}</Pill>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {job.age_groups.map((age) => <Pill key={age}>{age}</Pill>)}
                  <Pill tone="warning">Min. {job.min_license}</Pill>
                  {job.preferred_chapter_name && <Pill>{job.preferred_chapter_name}</Pill>}
                </div>

                <p className="mt-3 line-clamp-3 text-sm text-muted-foreground">{job.description}</p>
                <div className="mt-4 flex items-center justify-between gap-3 border-t border-border pt-3">
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CalendarDays className="h-3.5 w-3.5" />
                    Deadline {new Date(job.deadline).toLocaleDateString("id-ID")}
                  </span>
                  <Btn
                    size="sm"
                    disabled={!eligibility?.eligible}
                    onClick={() => {
                      setCoverLetter("");
                      setPortfolio("");
                      setSelectedJob(job);
                    }}
                  >
                    {eligibility?.eligible ? "Lamar Posisi" : eligibility?.reason ?? "Memeriksa"}
                  </Btn>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{job.location_details || job.preferred_chapter_name || "Lokasi belum ditentukan"}</span>
                  {job.salary_range && <span className="font-semibold text-foreground">{job.salary_range}</span>}
                </div>
                {eligibility?.reason && !eligibility.eligible && (
                  <p className="mt-2 text-xs text-destructive">{eligibility.reason}</p>
                )}
              </article>
            ))}
              </div>
            ) : (
              <Panel className="py-8 text-center text-sm text-muted-foreground">Tidak ada lowongan yang cocok dengan filter.</Panel>
            )}
          </>
        )
      ) : applicationsQ.isLoading ? (
        <p className="py-6 text-sm text-muted-foreground">Memuat lamaran…</p>
      ) : applicationsQ.isError ? (
        <p className="py-6 text-sm text-destructive">Lamaran belum dapat dimuat.</p>
      ) : !applicationsQ.data?.length ? (
        <Panel className="py-8 text-center text-sm text-muted-foreground">Belum ada lamaran yang dikirim.</Panel>
      ) : (
        <div className="space-y-3">
          {applicationsQ.data.map((application) => (
            <article key={application.id} className="rounded-lg border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-muted-foreground">Lamaran pelatih</p>
                  <h3 className="mt-1 font-bold">{application.applied_license_level.replaceAll("_", " ")}</h3>
                </div>
                <Pill tone={application.status === "accepted" ? "success" : application.status === "rejected" ? "danger" : application.status === "withdrawn" ? "neutral" : "warning"}>
                  {applicationLabels[application.status]}
                </Pill>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">
                KTA {application.kta_number ?? "Belum tercatat"} · Dikirim {new Date(application.created_at).toLocaleDateString("id-ID")}
              </p>
              {application.status === "rejected" ? (
                <div className="mt-4 flex items-center justify-between gap-3 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm">
                  <span className="font-medium">Lamaran terkirim</span>
                  <Pill tone="danger">Ditolak</Pill>
                </div>
              ) : application.status === "withdrawn" ? (
                <div className="mt-4 flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2 text-sm">
                  <span className="font-medium">Lamaran terkirim</span>
                  <Pill tone="neutral">Ditarik</Pill>
                </div>
              ) : (
                <ol className="mt-4 grid grid-cols-3 gap-2" aria-label="Tahapan lamaran">
                  {(["submitted", "shortlisted", "interview"] as const).map((stage, index) => {
                    const activeIndex = application.status === "accepted" ? 3 : ["submitted", "shortlisted", "interview"].indexOf(application.status);
                    const complete = index < activeIndex || application.status === "accepted";
                    const active = index === activeIndex;
                    return (
                      <li key={stage} className="min-w-0">
                        <div className={`mb-1 h-1 rounded-full ${complete || active ? "bg-primary" : "bg-muted"}`} />
                        <p className={`truncate text-[11px] ${complete || active ? "font-semibold text-foreground" : "text-muted-foreground"}`}>
                          {applicationLabels[stage]}
                        </p>
                      </li>
                    );
                  })}
                </ol>
              )}
              {application.status === "accepted" && <p className="mt-2 text-xs font-semibold text-success">Diterima</p>}
              {application.review_notes && (
                <p className="mt-3 rounded-md border border-border p-3 text-sm">Catatan: {application.review_notes}</p>
              )}
            </article>
          ))}
        </div>
      )}

      <Dialog open={selectedJob !== null} onOpenChange={(open) => { if (!open) setSelectedJob(null); }}>
        <DialogContent>
          <form onSubmit={submitApplication}>
            <DialogHeader>
              <DialogTitle>Lamar {selectedJob?.title}</DialogTitle>
              <DialogDescription>
                CV, pengalaman, KTA, dan lisensi verified dilampirkan otomatis saat dikirim.
              </DialogDescription>
            </DialogHeader>
            <div className="mt-4 space-y-4">
              <div className="rounded-md border border-border p-3 text-sm">
                <p className="text-xs text-muted-foreground">Pratinjau profil terdaftar</p>
                {cvQ.isLoading ? <p className="mt-2 text-muted-foreground">Memuat Coach CV…</p> : cvQ.data ? (
                  <>
                    <p className="mt-1 font-semibold">{cvQ.data.full_name} · {eligibility?.ktaNumber}</p>
                    <p className="mt-1">{cvQ.data.headline || "Headline belum diisi"}</p>
                    <p className="mt-1 text-muted-foreground">Lisensi verified: {cvQ.data.verified_licenses.map((license) => license.license_level.replaceAll("_", " ")).join(", ") || eligibility?.licenseLevel?.replaceAll("_", " ") || "Belum tercatat"}</p>
                    <p className="mt-1 text-muted-foreground">{cvQ.data.experiences.length} pengalaman · {cvQ.data.achievements.length} prestasi</p>
                    {cvQ.data.bio && <p className="mt-2 line-clamp-3 text-muted-foreground">{cvQ.data.bio}</p>}
                    {applicationSnapshot && (
                      <details className="mt-3 border-t border-border pt-3">
                        <summary className="cursor-pointer text-xs font-semibold">Rincian snapshot yang dilampirkan</summary>
                        <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words text-[11px] text-muted-foreground">{JSON.stringify(JSON.parse(applicationSnapshot), null, 2)}</pre>
                      </details>
                    )}
                  </>
                ) : <p className="mt-2 text-destructive">CV belum tersedia. Lengkapi Coach CV sebelum mengirim lamaran.</p>}
              </div>
              <label className="block text-sm font-medium">
                Surat Motivasi / Pengantar
                <textarea className="mt-1 min-h-24 w-full rounded-md border border-input bg-background p-3" value={coverLetter} onChange={(event) => setCoverLetter(event.target.value)} required />
              </label>
              <label className="block text-sm font-medium">
                Riwayat Melatih & Portofolio
                <textarea className="mt-1 min-h-20 w-full rounded-md border border-input bg-background p-3" value={portfolio} onChange={(event) => setPortfolio(event.target.value)} placeholder="Catatan tambahan (opsional)" />
              </label>
            </div>
            <DialogFooter className="mt-5">
              <Btn type="button" variant="outline" onClick={() => setSelectedJob(null)}>Batal</Btn>
              <Btn type="submit" disabled={applyMutation.isPending || cvQ.isLoading || !cvQ.data}>{applyMutation.isPending ? "Mengirim…" : "Kirim Lamaran"}</Btn>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}

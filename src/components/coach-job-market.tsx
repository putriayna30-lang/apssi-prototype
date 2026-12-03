import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BriefcaseBusiness, CalendarDays } from "lucide-react";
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
  checkCoachJobEligibility,
  fetchActiveJobPostings,
  fetchCoachMyApplications,
  type JobPosting,
} from "@/lib/coach-jobs";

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
          <div className="grid gap-3 lg:grid-cols-2">
            {jobsQ.data.map((job) => (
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
                {eligibility?.reason && !eligibility.eligible && (
                  <p className="mt-2 text-xs text-destructive">{eligibility.reason}</p>
                )}
              </article>
            ))}
          </div>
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
                Profil KTA dan lisensi terverifikasi dilampirkan otomatis.
              </DialogDescription>
            </DialogHeader>
            <div className="mt-4 space-y-4">
              <div className="rounded-md border border-border p-3 text-sm">
                <p className="text-xs text-muted-foreground">Ringkasan profil KTA</p>
                <p className="mt-1 font-semibold">{eligibility?.ktaNumber ?? "Nomor KTA belum tercatat"}</p>
                <p className="mt-1 text-muted-foreground">Lisensi {eligibility?.licenseLevel?.replaceAll("_", " ") ?? "Belum tercatat"}</p>
              </div>
              <label className="block text-sm font-medium">
                Surat Motivasi / Pengantar
                <textarea className="mt-1 min-h-24 w-full rounded-md border border-input bg-background p-3" value={coverLetter} onChange={(event) => setCoverLetter(event.target.value)} required />
              </label>
              <label className="block text-sm font-medium">
                Riwayat Melatih & Portofolio
                <textarea className="mt-1 min-h-24 w-full rounded-md border border-input bg-background p-3" value={portfolio} onChange={(event) => setPortfolio(event.target.value)} />
              </label>
            </div>
            <DialogFooter className="mt-5">
              <Btn type="button" variant="outline" onClick={() => setSelectedJob(null)}>Batal</Btn>
              <Btn type="submit" disabled={applyMutation.isPending}>{applyMutation.isPending ? "Mengirim…" : "Kirim Lamaran"}</Btn>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}

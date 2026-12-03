import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { BriefcaseBusiness, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Panel, Pill, SectionTitle, Segmented } from "@/components/kit";
import { Btn } from "@/components/kit";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import {
  closeClubJobPosting,
  createClubJobPosting,
  fetchClubJobPostings,
  fetchJobApplications,
  reviewCoachJobApplication,
  type ApplicationWithCoachDetail,
  type JobPosting,
} from "@/lib/coach-jobs";

export const Route = createFileRoute("/ssb_/jobs")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", search: { redirect: location.pathname } });
    return { user: data.user };
  },
  head: () => ({
    meta: [
      { title: "Bursa Kerja Pelatih · BolaID" },
      { name: "description", content: "Kelola lowongan dan rekrutmen pelatih berlisensi APSSI untuk SSB." },
      { property: "og:title", content: "Bursa Kerja Pelatih SSB" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SsbJobsPage,
});

const ageOptions = ["U-10", "U-12", "U-14", "U-16", "U-18"];
const licenseOptions = ["Grassroots", "Lisensi D Nasional", "Lisensi C PSSI / AFC", "Lisensi B AFC", "Lisensi A AFC"];

function SsbJobsPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const [selectedClubId, setSelectedClubId] = useState("");
  const [selectedJob, setSelectedJob] = useState<JobPosting | null>(null);
  const [selectedApplication, setSelectedApplication] = useState<ApplicationWithCoachDetail | null>(null);
  const [reviewStatus, setReviewStatus] = useState<"shortlisted" | "interview" | "accepted" | "rejected">("shortlisted");
  const [reviewNotes, setReviewNotes] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [ageGroups, setAgeGroups] = useState<string[]>(["U-14"]);
  const [form, setForm] = useState({
    title: "",
    employment_type: "full_time" as "full_time" | "part_time" | "contract" | "freelance",
    min_license: "Lisensi D Nasional",
    preferred_chapter_id: "",
    location_details: "",
    salary_range: "",
    description: "",
    requirements: "",
    deadline: "",
  });

  const membershipsQ = useQuery({
    queryKey: ["ssb-job-memberships", user.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("club_members")
        .select("club_id, role, clubs(id, name, city)")
        .eq("user_id", user.id);
      if (error) throw error;
      return data as Array<{
        club_id: string;
        role: "admin" | "owner" | "coach" | "staff";
        clubs: { id: string; name: string; city: string } | null;
      }>;
    },
  });

  const chaptersQ = useQuery({
    queryKey: ["ssb-job-chapters"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("apssi_chapters")
        .select("id, name, code, level")
        .eq("level", "kab_kota")
        .order("name");
      if (error) throw error;
      return data;
    },
  });

  const memberships = membershipsQ.data ?? [];
  const evaluatorMemberships = memberships.filter((membership) => membership.role === "admin" || membership.role === "staff" || membership.role === "owner");
  const clubId = selectedClubId || evaluatorMemberships[0]?.club_id || "";
  const club = evaluatorMemberships.find((membership) => membership.club_id === clubId)?.clubs;

  const jobsQ = useQuery({
    queryKey: ["ssb-club-job-postings", clubId],
    enabled: !!clubId,
    queryFn: () => fetchClubJobPostings(clubId),
  });

  const applicationsQ = useQuery({
    queryKey: ["ssb-job-applications", selectedJob?.id],
    enabled: !!selectedJob,
    queryFn: () => fetchJobApplications(selectedJob!.id),
  });

  const createMutation = useMutation({
    mutationFn: () => {
      if (!form.title.trim() || !form.description.trim() || !form.deadline) throw new Error("Judul, deskripsi, dan deadline wajib diisi.");
      return createClubJobPosting(clubId, {
        title: form.title,
        employment_type: form.employment_type,
        age_groups: ageGroups,
        min_license: form.min_license,
        preferred_chapter_id: form.preferred_chapter_id || null,
        location_details: form.location_details,
        salary_range: form.salary_range || null,
        description: form.description,
        requirements: form.requirements || null,
        deadline: form.deadline,
        status: "open",
      });
    },
    onSuccess: async () => {
      toast.success("Lowongan pelatih berhasil dipublikasikan.");
      setCreateOpen(false);
      setForm({ title: "", employment_type: "full_time", min_license: "Lisensi D Nasional", preferred_chapter_id: "", location_details: "", salary_range: "", description: "", requirements: "", deadline: "" });
      setAgeGroups(["U-14"]);
      await queryClient.invalidateQueries({ queryKey: ["ssb-club-job-postings", clubId] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const closeMutation = useMutation({
    mutationFn: (postingId: string) => closeClubJobPosting(postingId),
    onSuccess: async () => {
      toast.success("Lowongan ditutup.");
      await queryClient.invalidateQueries({ queryKey: ["ssb-club-job-postings", clubId] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const reviewMutation = useMutation({
    mutationFn: () => {
      if (!selectedApplication) throw new Error("Pelamar belum dipilih.");
      return reviewCoachJobApplication(selectedApplication.id, reviewStatus, reviewNotes);
    },
    onSuccess: async () => {
      toast.success("Status rekrutmen diperbarui.");
      setSelectedApplication(null);
      setReviewNotes("");
      await queryClient.invalidateQueries({ queryKey: ["ssb-job-applications", selectedJob?.id] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const submitCreate = (event: FormEvent) => {
    event.preventDefault();
    createMutation.mutate();
  };

  if (membershipsQ.isLoading) return <p className="text-sm text-muted-foreground">Memuat keanggotaan SSB…</p>;
  if (membershipsQ.isError) return <p className="text-sm text-destructive">Keanggotaan SSB gagal dimuat.</p>;
  if (!evaluatorMemberships.length) {
    return (
      <div className="mx-auto max-w-lg">
        <PageHeader eyebrow="Bursa kerja" title="Akses Evaluator" />
        <Panel><div className="flex gap-3 text-sm"><ShieldAlert className="h-5 w-5 shrink-0 text-warning" />Akun ini bukan admin atau staf klub.</div></Panel>
      </div>
    );
  }

  return (
    <div>
      <PageHeader eyebrow="Rekrutmen pelatih" title={club?.name ?? "Bursa Kerja SSB"}>
        <p className="mt-2 text-sm text-muted-foreground">Publikasikan lowongan dan kelola tahap rekrutmen pelatih berlisensi.</p>
      </PageHeader>

      {evaluatorMemberships.length > 1 && (
        <Segmented
          className="mb-4 max-w-md"
          value={clubId}
          onChange={setSelectedClubId}
          options={evaluatorMemberships.map((membership) => ({ value: membership.club_id, label: membership.clubs?.name ?? "SSB" }))}
        />
      )}

      <div className="mb-4 flex justify-end">
        <Btn size="sm" onClick={() => setCreateOpen(true)}>Publikasi Lowongan</Btn>
      </div>

      {jobsQ.isLoading ? (
        <p className="py-8 text-sm text-muted-foreground">Memuat lowongan…</p>
      ) : jobsQ.isError ? (
        <p className="py-8 text-sm text-destructive">Lowongan gagal dimuat.</p>
      ) : !jobsQ.data?.length ? (
        <Panel className="py-8 text-center text-sm text-muted-foreground">Belum ada lowongan klub.</Panel>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {jobsQ.data.map((job) => {
            const applicationCount = job.id === selectedJob?.id ? applicationsQ.data?.length ?? 0 : null;
            return (
              <article key={job.id} className="rounded-lg border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-md bg-primary/10 text-primary"><BriefcaseBusiness className="h-5 w-5" /></span>
                    <div><h3 className="font-bold">{job.title}</h3><p className="mt-1 text-sm text-muted-foreground">Deadline {new Date(job.deadline).toLocaleDateString("id-ID")}</p></div>
                  </div>
                  <Pill tone={job.status === "open" ? "success" : "neutral"}>{job.status === "open" ? "Aktif" : job.status === "closed" ? "Ditutup" : "Draft"}</Pill>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {job.age_groups.map((age) => <Pill key={age}>{age}</Pill>)}
                  <Pill tone="warning">{job.min_license}</Pill>
                </div>
                <div className="mt-4 flex gap-2 border-t border-border pt-3">
                  <Btn size="sm" variant="outline" onClick={() => setSelectedJob(job)}>
                    Pelamar{applicationCount !== null ? ` (${applicationCount})` : ""}
                  </Btn>
                  {job.status === "open" && <Btn size="sm" variant="outline" onClick={() => closeMutation.mutate(job.id)} disabled={closeMutation.isPending}>Tutup Lowongan</Btn>}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <form onSubmit={submitCreate}>
            <DialogHeader><DialogTitle>Publikasi Lowongan Pelatih</DialogTitle><DialogDescription>Lowongan aktif dapat dilamar pelatih ber-KTA APSSI yang memenuhi syarat.</DialogDescription></DialogHeader>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium sm:col-span-2">Judul Pekerjaan
                <input className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required />
              </label>
              <fieldset className="sm:col-span-2"><legend className="text-sm font-medium">Kategori Usia</legend><div className="mt-2 flex flex-wrap gap-2">{ageOptions.map((age) => <button type="button" key={age} onClick={() => setAgeGroups((current) => current.includes(age) ? current.filter((item) => item !== age) : [...current, age])} className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${ageGroups.includes(age) ? "border-primary bg-primary text-primary-foreground" : "bg-background"}`}>{age}</button>)}</div></fieldset>
              <label className="block text-sm font-medium">Lisensi Minimal
                <select className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" value={form.min_license} onChange={(event) => setForm({ ...form, min_license: event.target.value })}>{licenseOptions.map((license) => <option key={license}>{license}</option>)}</select>
              </label>
              <label className="block text-sm font-medium">Tipe Pekerjaan
                <select className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" value={form.employment_type} onChange={(event) => setForm({ ...form, employment_type: event.target.value as typeof form.employment_type })}><option value="full_time">Full Time</option><option value="part_time">Part Time</option><option value="contract">Kontrak</option><option value="freelance">Freelance</option></select>
              </label>
              <label className="block text-sm font-medium sm:col-span-2">Domisili Chapter APSSI
                <select className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" value={form.preferred_chapter_id} onChange={(event) => setForm({ ...form, preferred_chapter_id: event.target.value })}><option value="">Semua Chapter</option>{chaptersQ.data?.map((chapter) => <option key={chapter.id} value={chapter.id}>{chapter.name}</option>)}</select>
              </label>
              <label className="block text-sm font-medium">Lokasi Latihan
                <input className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" value={form.location_details} onChange={(event) => setForm({ ...form, location_details: event.target.value })} />
              </label>
              <label className="block text-sm font-medium">Batas Akhir
                <input type="date" className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" value={form.deadline} min={new Date().toISOString().slice(0, 10)} onChange={(event) => setForm({ ...form, deadline: event.target.value })} required />
              </label>
              <label className="block text-sm font-medium sm:col-span-2">Rentang Gaji / Benefit
                <input className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" value={form.salary_range} onChange={(event) => setForm({ ...form, salary_range: event.target.value })} />
              </label>
              <label className="block text-sm font-medium sm:col-span-2">Deskripsi Tugas & Benefit
                <textarea className="mt-1 min-h-24 w-full rounded-md border border-input bg-background p-3" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} required />
              </label>
              <label className="block text-sm font-medium sm:col-span-2">Persyaratan Tambahan
                <textarea className="mt-1 min-h-20 w-full rounded-md border border-input bg-background p-3" value={form.requirements} onChange={(event) => setForm({ ...form, requirements: event.target.value })} />
              </label>
            </div>
            <DialogFooter className="mt-5"><Btn type="button" variant="outline" onClick={() => setCreateOpen(false)}>Batal</Btn><Btn type="submit" disabled={createMutation.isPending}>{createMutation.isPending ? "Memublikasikan…" : "Publikasikan"}</Btn></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={selectedJob !== null} onOpenChange={(open) => { if (!open) setSelectedJob(null); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader><DialogTitle>Antrean Pelamar</DialogTitle><DialogDescription>{selectedJob?.title}</DialogDescription></DialogHeader>
          {applicationsQ.isLoading ? <p className="py-6 text-sm text-muted-foreground">Memuat pelamar…</p> : applicationsQ.isError ? <p className="py-6 text-sm text-destructive">Pelamar gagal dimuat.</p> : !applicationsQ.data?.length ? <p className="py-6 text-sm text-muted-foreground">Belum ada pelamar.</p> : (
            <div className="mt-4 space-y-3">{applicationsQ.data.map((application) => (
              <article key={application.id} className="rounded-lg border border-border p-4">
                <div className="flex items-start justify-between gap-3"><div><h3 className="font-bold">{application.coach_name}</h3><p className="mt-1 font-mono text-xs text-primary">{application.kta_number ?? "KTA belum tercatat"}</p></div><Pill tone={application.is_sanctioned ? "danger" : "success"}>{application.is_sanctioned ? "Tersanksi Komdis" : "Bersih Komdis"}</Pill></div>
                <p className="mt-3 text-sm text-muted-foreground">Lisensi: {application.applied_license_level.replaceAll("_", " ")} · Chapter: {application.chapter_name ?? "Tidak tercatat"}</p>
                <p className="mt-3 line-clamp-3 text-sm">{application.cover_letter}</p>
                <Btn className="mt-3" size="sm" variant="outline" onClick={() => { setSelectedApplication(application); setReviewStatus(application.status === "submitted" ? "shortlisted" : application.status as typeof reviewStatus); setReviewNotes(application.review_notes ?? ""); }}>Lihat Detail</Btn>
              </article>
            ))}</div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={selectedApplication !== null} onOpenChange={(open) => { if (!open) setSelectedApplication(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{selectedApplication?.coach_name}</DialogTitle><DialogDescription>Evaluasi profil pelatih dan riwayat lamaran.</DialogDescription></DialogHeader>
          {selectedApplication && <div className="mt-4 space-y-4"><div className="flex flex-wrap gap-2"><Pill tone="success">KTA {selectedApplication.kta_number}</Pill><Pill tone={selectedApplication.is_sanctioned ? "danger" : "success"}>{selectedApplication.is_sanctioned ? "Tersanksi Komdis" : "Bersih Komdis"}</Pill></div><p className="text-sm">Lisensi: <strong>{selectedApplication.applied_license_level.replaceAll("_", " ")}</strong></p><p className="text-sm">Chapter: {selectedApplication.chapter_name ?? "Tidak tercatat"}</p><div className="rounded-md border border-border p-3"><p className="text-xs text-muted-foreground">Surat Pengantar</p><p className="mt-1 text-sm">{selectedApplication.cover_letter}</p></div><div className="rounded-md border border-border p-3"><p className="text-xs text-muted-foreground">Portofolio</p><p className="mt-1 text-sm">{selectedApplication.portfolio_summary || "Belum dilampirkan"}</p></div><label className="block text-sm font-medium">Tahap Rekrutmen<select className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" value={reviewStatus} onChange={(event) => setReviewStatus(event.target.value as typeof reviewStatus)}><option value="shortlisted">Shortlist</option><option value="interview">Panggil Wawancara</option><option value="accepted">Terima</option><option value="rejected">Tolak</option></select></label><label className="block text-sm font-medium">Catatan Evaluasi<textarea className="mt-1 min-h-20 w-full rounded-md border border-input bg-background p-3" value={reviewNotes} onChange={(event) => setReviewNotes(event.target.value)} /></label></div>}
          <DialogFooter className="mt-5"><Btn variant="outline" onClick={() => setSelectedApplication(null)}>Batal</Btn><Btn onClick={() => reviewMutation.mutate()} disabled={reviewMutation.isPending}>{reviewMutation.isPending ? "Memproses…" : "Perbarui Status"}</Btn></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

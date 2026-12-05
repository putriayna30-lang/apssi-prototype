import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Btn, Panel, Pill, SectionTitle } from "@/components/kit";
import {
  deleteCoachExperience,
  fetchCoachFullCV,
  updateCoachBioAndSpecializations,
  upsertCoachExperience,
  validateCoachCvCompleteness,
  type CoachExperienceInput,
} from "@/lib/apssi";
import { generateKtaVerificationUrl } from "@/lib/apssi-kta";

const specializationOptions = [
  "Grassroots",
  "Youth Development",
  "Goalkeeping",
  "Physical Conditioning",
  "Tactical Analysis",
];
const ageGroupOptions = ["U8", "U10", "U12", "U14", "U16", "U18", "Senior"];

const emptyExperience = (): CoachExperienceInput => ({
  organization_name: "",
  role_title: "",
  age_group: "",
  start_year: new Date().getFullYear(),
  end_year: null,
  is_current: true,
  achievements: "",
});

export function CoachCvEditor({ coachUserId }: { coachUserId: string }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    headline: "",
    bio: "",
    domicile: "",
    phone_contact: "",
    specializations: [] as string[],
    target_age_groups: [] as string[],
  });
  const [editingExperience, setEditingExperience] = useState<CoachExperienceInput | null>(null);

  const cvQ = useQuery({
    queryKey: ["coach-full-cv", coachUserId],
    queryFn: () => fetchCoachFullCV(coachUserId),
    enabled: Boolean(coachUserId),
  });

  useEffect(() => {
    if (!cvQ.data) return;
    setForm({
      headline: cvQ.data.headline,
      bio: cvQ.data.bio,
      domicile: cvQ.data.domicile,
      phone_contact: cvQ.data.phone_contact,
      specializations: cvQ.data.specializations,
      target_age_groups: cvQ.data.target_age_groups,
    });
  }, [cvQ.data]);

  const invalidateCv = () => queryClient.invalidateQueries({ queryKey: ["coach-full-cv", coachUserId] });
  const saveProfile = useMutation({
    mutationFn: () => updateCoachBioAndSpecializations(coachUserId, form),
    onSuccess: () => {
      toast.success("Profil Coach CV diperbarui.");
      void invalidateCv();
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const saveExperience = useMutation({
    mutationFn: (experience: CoachExperienceInput) => upsertCoachExperience(coachUserId, experience),
    onSuccess: () => {
      toast.success("Riwayat pengalaman disimpan.");
      setEditingExperience(null);
      void invalidateCv();
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const removeExperience = useMutation({
    mutationFn: (experienceId: string) => deleteCoachExperience(coachUserId, experienceId),
    onSuccess: () => {
      toast.success("Riwayat pengalaman dihapus.");
      void invalidateCv();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (cvQ.isPending) {
    return <Panel className="mt-5"><p className="text-sm text-muted-foreground">Memuat Coach CV…</p></Panel>;
  }
  if (cvQ.isError) {
    return <Panel className="mt-5"><p className="text-sm text-destructive">Coach CV belum dapat dimuat.</p></Panel>;
  }
  if (!cvQ.data) {
    return (
      <Panel className="mt-5">
        <SectionTitle eyebrow="Coach CV & Portofolio Profesional" title="Mulai dari pengajuan KTA" />
        <p className="text-sm text-muted-foreground">Profil KTA diperlukan untuk menyimpan CV dan riwayat kepelatihan.</p>
      </Panel>
    );
  }

  const cv = cvQ.data;
  const completeness = validateCoachCvCompleteness({
    headline: form.headline,
    bio: form.bio,
    domicile: form.domicile,
    specializations: form.specializations,
    targetAgeGroups: form.target_age_groups,
    experienceCount: cv.experiences.length,
    hasVerifiedLicense: cv.verified_licenses.length > 0,
  });
  const toggleItem = (field: "specializations" | "target_age_groups", value: string) => {
    setForm((current) => ({
      ...current,
      [field]: current[field].includes(value)
        ? current[field].filter((item) => item !== value)
        : [...current[field], value],
    }));
  };

  const submitExperience = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingExperience?.organization_name.trim() || !editingExperience.role_title.trim()) {
      toast.error("Klub dan peran wajib diisi.");
      return;
    }
    if (!editingExperience.is_current && !editingExperience.end_year) {
      toast.error("Tahun selesai wajib diisi untuk pengalaman yang sudah berakhir.");
      return;
    }
    saveExperience.mutate({
      ...editingExperience,
      age_group: editingExperience.age_group || null,
      end_year: editingExperience.is_current ? null : editingExperience.end_year,
      achievements: editingExperience.achievements || null,
    });
  };

  return (
    <Panel className="mt-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <SectionTitle eyebrow="Coach CV & Portofolio Profesional" title="Profil kepelatihan" />
        <Pill tone={completeness.complete ? "success" : "warning"}>Kelengkapan {completeness.percentage}%</Pill>
      </div>

      <form
        className="mt-4 grid gap-4 md:grid-cols-2"
        onSubmit={(event) => { event.preventDefault(); saveProfile.mutate(); }}
      >
        <label className="text-sm font-medium md:col-span-2">
          Headline profesional
          <input
            className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3"
            value={form.headline}
            onChange={(event) => setForm((current) => ({ ...current, headline: event.target.value }))}
            placeholder="Head Coach SSB / Grassroots Specialist"
            maxLength={120}
          />
        </label>
        <label className="text-sm font-medium md:col-span-2">
          Bio
          <textarea
            className="mt-1 min-h-24 w-full rounded-md border border-input bg-background p-3"
            value={form.bio}
            onChange={(event) => setForm((current) => ({ ...current, bio: event.target.value }))}
            maxLength={2000}
          />
        </label>
        <label className="text-sm font-medium">
          Domisili
          <input
            className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3"
            value={form.domicile}
            onChange={(event) => setForm((current) => ({ ...current, domicile: event.target.value }))}
            placeholder="Kota Makassar"
            maxLength={120}
          />
        </label>
        <label className="text-sm font-medium">
          Nomor kontak pribadi <span className="font-normal text-muted-foreground">(tidak ditampilkan publik)</span>
          <input
            className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3"
            value={form.phone_contact}
            onChange={(event) => setForm((current) => ({ ...current, phone_contact: event.target.value }))}
            maxLength={40}
          />
        </label>

        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">Spesialisasi</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {specializationOptions.map((item) => (
              <label key={item} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.specializations.includes(item)} onChange={() => toggleItem("specializations", item)} />
                {item}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">Kelompok usia binaan</legend>
          <div className="flex flex-wrap gap-2">
            {ageGroupOptions.map((item) => (
              <label key={item} className="flex items-center gap-1.5 rounded-md border px-2 py-1 text-sm">
                <input type="checkbox" checked={form.target_age_groups.includes(item)} onChange={() => toggleItem("target_age_groups", item)} />
                {item}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap items-center gap-3 md:col-span-2">
          <Btn type="submit" disabled={saveProfile.isPending}>{saveProfile.isPending ? "Menyimpan…" : "Simpan profil CV"}</Btn>
          {cv.verification_token && cv.registration_status === "registered" && (
            <a href={generateKtaVerificationUrl(cv.verification_token)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-semibold text-primary underline">
              Pratinjau Coach CV Publik <ExternalLink className="h-4 w-4" />
            </a>
          )}
        </div>
      </form>

      <div className="mt-6 grid gap-6 border-t border-border pt-5 lg:grid-cols-[1.3fr_1fr]">
        <section>
          <div className="flex items-center justify-between gap-3">
            <SectionTitle eyebrow="Riwayat" title="Pengalaman melatih" />
            <Btn type="button" size="sm" variant="outline" onClick={() => setEditingExperience(emptyExperience())}>
              <Plus className="h-4 w-4" /> Tambah
            </Btn>
          </div>
          {cv.experiences.length ? (
            <ul className="mt-3 divide-y divide-border">
              {cv.experiences.map((experience) => (
                <li key={experience.id} className="flex items-start gap-3 py-3 first:pt-0">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{experience.role_title} · {experience.organization_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {experience.start_year}–{experience.is_current ? "Sekarang" : experience.end_year ?? "-"}
                      {experience.age_group ? ` · ${experience.age_group}` : ""}
                    </p>
                    {experience.achievements && <p className="mt-1 text-sm text-muted-foreground">{experience.achievements}</p>}
                  </div>
                  <Btn type="button" variant="ghost" size="sm" aria-label={`Edit ${experience.organization_name}`} onClick={() => setEditingExperience(experience)}>
                    <Pencil className="h-4 w-4" />
                  </Btn>
                  <Btn type="button" variant="ghost" size="sm" aria-label={`Hapus ${experience.organization_name}`} disabled={removeExperience.isPending} onClick={() => removeExperience.mutate(experience.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Btn>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">Belum ada riwayat pengalaman.</p>
          )}

          {editingExperience && (
            <form className="mt-4 grid gap-3 rounded-md border border-border p-3 sm:grid-cols-2" onSubmit={submitExperience}>
              <label className="text-sm font-medium">Klub / organisasi
                <input required className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" value={editingExperience.organization_name} onChange={(event) => setEditingExperience({ ...editingExperience, organization_name: event.target.value })} />
              </label>
              <label className="text-sm font-medium">Peran
                <input required className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" value={editingExperience.role_title} onChange={(event) => setEditingExperience({ ...editingExperience, role_title: event.target.value })} placeholder="Pelatih Kepala" />
              </label>
              <label className="text-sm font-medium">Kelompok usia
                <input className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" value={editingExperience.age_group ?? ""} onChange={(event) => setEditingExperience({ ...editingExperience, age_group: event.target.value })} placeholder="U14" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm font-medium">Mulai
                  <input required type="number" min="1950" max={new Date().getFullYear()} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" value={editingExperience.start_year} onChange={(event) => setEditingExperience({ ...editingExperience, start_year: Number(event.target.value) })} />
                </label>
                <label className="text-sm font-medium">Sampai
                  <input type="number" min={editingExperience.start_year} max={new Date().getFullYear()} disabled={editingExperience.is_current} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 disabled:opacity-50" value={editingExperience.end_year ?? ""} onChange={(event) => setEditingExperience({ ...editingExperience, end_year: event.target.value ? Number(event.target.value) : null })} />
                </label>
              </div>
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input type="checkbox" checked={editingExperience.is_current} onChange={(event) => setEditingExperience({ ...editingExperience, is_current: event.target.checked, end_year: event.target.checked ? null : editingExperience.end_year })} />
                Masih aktif
              </label>
              <label className="text-sm font-medium sm:col-span-2">Prestasi / tanggung jawab
                <textarea className="mt-1 min-h-16 w-full rounded-md border border-input bg-background p-3" value={editingExperience.achievements ?? ""} onChange={(event) => setEditingExperience({ ...editingExperience, achievements: event.target.value })} />
              </label>
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit" size="sm" disabled={saveExperience.isPending}>{saveExperience.isPending ? "Menyimpan…" : "Simpan pengalaman"}</Btn>
                <Btn type="button" size="sm" variant="outline" onClick={() => setEditingExperience(null)}>Batal</Btn>
              </div>
            </form>
          )}
        </section>

        <section>
          <SectionTitle eyebrow="Kredensial" title="Lisensi terverifikasi" />
          {cv.verified_licenses.length ? (
            <ul className="mt-3 space-y-2">
              {cv.verified_licenses.map((license) => (
                <li key={`${license.license_level}:${license.license_number}`} className="flex items-start gap-2 rounded-md border border-border p-3">
                  <BadgeCheck className="mt-0.5 h-4 w-4 text-success" />
                  <div><p className="text-sm font-semibold">{license.license_level.replaceAll("_", " ")}</p><p className="text-xs text-muted-foreground">{license.license_number}{license.expiry_date ? ` · Berlaku hingga ${new Date(license.expiry_date).toLocaleDateString("id-ID")}` : " · Tanpa tanggal kedaluwarsa"}</p></div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">Belum ada lisensi aktif yang terverifikasi.</p>
          )}
          {!!cv.achievements.length && (
            <div className="mt-5">
              <SectionTitle eyebrow="Portofolio" title="Prestasi & sertifikasi" />
              <ul className="mt-3 space-y-2">
                {cv.achievements.map((achievement) => (
                  <li key={achievement.id} className="rounded-md border border-border p-3">
                    <p className="text-sm font-semibold">{achievement.title} · {achievement.year}</p>
                    {achievement.description && <p className="mt-1 text-xs text-muted-foreground">{achievement.description}</p>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </Panel>
  );
}
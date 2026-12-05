import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Download, Library, Upload } from "lucide-react";
import { toast } from "sonner";
import { Btn, Panel, Pill, SectionTitle } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import {
  AGE_GROUPS,
  DEFAULT_PHASES,
  FILANESIA_MOMENTS,
  calculateTotalDuration,
  recommendCoachingPoints,
  type AgeGroup,
  type FilanesiaMoment,
  type FilanesiaPhase,
  type PhaseType,
} from "@/lib/filanesia";

const phaseLabels: Record<PhaseType, string> = {
  warmup: "Warm-up & Aktivasi",
  main_1: "Latihan Utama 1",
  main_2: "Latihan Utama 2",
  cooldown: "Cool-down & Refleksi",
};

type Drill = {
  id: string;
  title: string;
  description: string;
  duration_minutes: number;
  coaching_points: string[];
  diagram_url: string | null;
  video_url: string | null;
  phase_type: PhaseType;
};

export function FilanesiaSessionBuilder({ clubId }: { clubId?: string }) {
  const [title, setTitle] = useState("");
  const [objective, setObjective] = useState("");
  const [ageGroup, setAgeGroup] = useState<AgeGroup>("U10-U13");
  const [moment, setMoment] = useState<FilanesiaMoment>("attacking");
  const [playerCount, setPlayerCount] = useState(14);
  const [equipment, setEquipment] = useState(["Bola", "Rompi", "Cone", "Gawang Mini"]);
  const [visibility, setVisibility] = useState<"private" | "club" | "public">("private");
  const [phases, setPhases] = useState<FilanesiaPhase[]>(DEFAULT_PHASES.map((phase) => ({ ...phase })));
  const [activePhase, setActivePhase] = useState<PhaseType>("warmup");

  const drillsQ = useQuery({
    queryKey: ["coaching-drills-library", ageGroup, moment],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("coaching_drills")
        .select("id, title, description, duration_minutes, coaching_points, diagram_url, video_url, phase_type")
        .eq("is_public", true)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Drill[];
    },
  });

  const totalDuration = useMemo(() => calculateTotalDuration(phases), [phases]);

  const updatePhase = (type: PhaseType, patch: Partial<FilanesiaPhase>) => {
    setPhases((current) => current.map((phase) => phase.type === type ? { ...phase, ...patch } : phase));
  };

  const uploadDiagram = async (phaseType: PhaseType, file: File) => {
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) throw new Error("Silakan masuk untuk mengunggah diagram.");
    const safeName = file.name.replace(/[^a-zA-Z0-9._\-]/g, "_");
    const path = `${userId}/${Date.now()}_${safeName}`;
    const { error } = await supabase.storage.from("coaching-diagrams").upload(path, file, { upsert: false });
    if (error) throw error;
    const { data } = supabase.storage.from("coaching-diagrams").getPublicUrl(path);
    updatePhase(phaseType, { diagram_url: data.publicUrl });
  };

  const savePlan = useMutation({
    mutationFn: async (publicationStatus: "draft" | "published") => {
      if (!title.trim() || !objective.trim()) throw new Error("Judul dan tujuan latihan wajib diisi.");
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!userData.user) throw new Error("Autentikasi diperlukan.");
      const payload = {
        author_user_id: userData.user.id,
        club_id: clubId ?? null,
        title: title.trim(),
        description: "",
        training_objective: objective.trim(),
        age_group: ageGroup,
        filanesia_moment: moment,
        category: "Filanesia Grassroots",
        player_count: playerCount,
        total_duration_minutes: totalDuration,
        equipment,
        phases,
        coaching_points: recommendCoachingPoints(moment),
        visibility,
        publication_status: publicationStatus,
      };
      const { data, error } = await (supabase as any).from("coaching_session_plans").insert(payload).select("id").single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_data, status) => toast.success(status === "published" ? "Session plan dipublikasikan." : "Session plan disimpan sebagai draf."),
    onError: (error) => toast.error(error instanceof Error ? error.message : "Session plan gagal disimpan."),
  });

  const active = phases.find((phase) => phase.type === activePhase)!;

  const applyDrill = (drill: Drill) => {
    updatePhase(drill.phase_type, {
      title: drill.title,
      description: drill.description,
      duration_minutes: drill.duration_minutes,
      coaching_points: drill.coaching_points ?? [],
      diagram_url: drill.diagram_url ?? "",
      video_url: drill.video_url ?? "",
    });
    setActivePhase(drill.phase_type);
    toast.success(`${drill.title} ditambahkan ke fase latihan.`);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
      <div className="space-y-4">
        <Panel>
          <SectionTitle eyebrow="Filanesia Session Plan" title="Informasi sesi" />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium sm:col-span-2">Judul sesi<input value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1 h-10 w-full rounded-md border bg-background px-3" /></label>
            <label className="text-sm font-medium sm:col-span-2">Tujuan Latihan<textarea value={objective} onChange={(event) => setObjective(event.target.value)} rows={3} className="mt-1 w-full rounded-md border bg-background px-3 py-2" /></label>
            <label className="text-sm font-medium">Kelompok Usia<select value={ageGroup} onChange={(event) => setAgeGroup(event.target.value as AgeGroup)} className="mt-1 h-10 w-full rounded-md border bg-background px-3">{Object.entries(AGE_GROUPS).map(([value, label]) => <option key={value} value={value}>{value} — {label}</option>)}</select></label>
            <label className="text-sm font-medium">Momen Filanesia<select value={moment} onChange={(event) => setMoment(event.target.value as FilanesiaMoment)} className="mt-1 h-10 w-full rounded-md border bg-background px-3">{Object.entries(FILANESIA_MOMENTS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label className="text-sm font-medium">Jumlah pemain<input type="number" min={1} max={99} value={playerCount} onChange={(event) => setPlayerCount(Number(event.target.value))} className="mt-1 h-10 w-full rounded-md border bg-background px-3" /></label>
            <div className="text-sm font-medium">Durasi total<Pill tone="pitch" className="mt-2 block w-fit">{totalDuration} menit</Pill></div>
            <label className="text-sm font-medium sm:col-span-2">Perlengkapan<input value={equipment.join(", ")} onChange={(event) => setEquipment(event.target.value.split(",").map((item) => item.trim()).filter(Boolean))} className="mt-1 h-10 w-full rounded-md border bg-background px-3" /></label>
          </div>
        </Panel>

        <Panel>
          <SectionTitle eyebrow="4 fase baku" title="Editor Fase Latihan" />
          <div className="mt-4 flex flex-wrap gap-2">
            {phases.map((phase) => <Btn key={phase.type} size="sm" variant={activePhase === phase.type ? "default" : "outline"} onClick={() => setActivePhase(phase.type)}>{phaseLabels[phase.type]} · {phase.duration_minutes}'</Btn>)}
          </div>
          <div className="mt-4 grid gap-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
              <label className="text-sm font-medium">Judul drill<input value={active.title} onChange={(event) => updatePhase(active.type, { title: event.target.value })} className="mt-1 h-10 w-full rounded-md border bg-background px-3" /></label>
              <label className="text-sm font-medium">Durasi (menit)<input type="number" min={1} max={120} value={active.duration_minutes} onChange={(event) => updatePhase(active.type, { duration_minutes: Number(event.target.value) })} className="mt-1 h-10 w-full rounded-md border bg-background px-3" /></label>
            </div>
            <label className="text-sm font-medium">Deskripsi area & aturan<textarea value={active.description} onChange={(event) => updatePhase(active.type, { description: event.target.value })} rows={4} className="mt-1 w-full rounded-md border bg-background px-3 py-2" /></label>
            <label className="text-sm font-medium">Poin Pelatih (pisahkan baris)<textarea value={active.coaching_points.join("\n")} onChange={(event) => updatePhase(active.type, { coaching_points: event.target.value.split("\n") })} rows={4} className="mt-1 w-full rounded-md border bg-background px-3 py-2" /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium">Diagram / ilustrasi URL<input value={active.diagram_url} onChange={(event) => updatePhase(active.type, { diagram_url: event.target.value })} placeholder="https://…" className="mt-1 h-10 w-full rounded-md border bg-background px-3" /></label>
              <label className="text-sm font-medium">Video YouTube / eksternal<input value={active.video_url} onChange={(event) => updatePhase(active.type, { video_url: event.target.value })} placeholder="https://youtube.com/…" className="mt-1 h-10 w-full rounded-md border bg-background px-3" /></label>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium"><Upload className="h-4 w-4" /> Unggah diagram<input type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadDiagram(active.type, file).catch((error) => toast.error(error instanceof Error ? error.message : "Unggah gagal.")); }} /></label>
          </div>
        </Panel>

        <section className="print-layout rounded-lg border bg-card p-6">
          <div className="text-center"><Pill tone="pitch">PSSI · APSSI</Pill><h2 className="mt-3 font-bold">{title || "Lembar Sesi Latihan Filanesia"}</h2><p className="text-sm">{objective || "Tujuan latihan belum ditulis"} · {ageGroup} · {totalDuration} menit</p></div>
          <div className="mt-5 grid gap-2">
            {phases.map((phase) => <div key={phase.type} className="grid gap-2 rounded-md border p-3 sm:grid-cols-[170px_1fr]"><div><Pill>{phase.duration_minutes} menit</Pill><p className="mt-2 text-sm font-semibold">{phase.title}</p></div><div className="text-xs"><p>{phase.description}</p>{phase.diagram_url && <p className="mt-1">Diagram: {phase.diagram_url}</p>}</div></div>)}
          </div>
        </section>
      </div>

      <aside className="space-y-4">
        <Panel>
          <SectionTitle eyebrow="Exercise Library" title="Ambil Drill" />
          <div className="mt-3 space-y-2">
            {(drillsQ.data ?? []).slice(0, 8).map((drill) => <button key={drill.id} type="button" onClick={() => applyDrill(drill)} className="w-full rounded-md border p-3 text-left"><span className="flex items-center gap-2 text-sm font-semibold"><Library className="h-4 w-4" />{drill.title}</span><span className="mt-1 block text-xs text-muted-foreground">{drill.duration_minutes} menit · {phaseLabels[drill.phase_type]}</span></button>)}
            {!drillsQ.isLoading && !drillsQ.data?.length && <p className="text-xs text-muted-foreground">Belum ada materi publik.</p>}
          </div>
        </Panel>
        <Panel>
          <SectionTitle eyebrow="Publikasi" title="Akses & Status" />
          <label className="mt-3 block text-sm font-medium">Visibilitas<select value={visibility} onChange={(event) => setVisibility(event.target.value as typeof visibility)} className="mt-1 h-10 w-full rounded-md border bg-background px-3"><option value="private">Privat — hanya saya</option><option value="club">Klub — anggota SSB</option><option value="public">Publik — seluruh pelatih APSSI</option></select></label>
          <div className="mt-4 grid gap-2"><Btn variant="outline" disabled={savePlan.isPending} onClick={() => savePlan.mutate("draft")}>Simpan sebagai Draf</Btn><Btn disabled={savePlan.isPending} onClick={() => savePlan.mutate("published")}>Publikasikan ke APSSI</Btn><Btn variant="outline" onClick={() => window.print()}><Download className="h-4 w-4" /> Cetak / Simpan PDF</Btn></div>
        </Panel>
      </aside>

      <style>{`@media print { body * { visibility:hidden; } .print-layout, .print-layout * { visibility:visible; } .print-layout { position:absolute; inset:0; border:0; } }`}</style>
    </div>
  );
}

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, Copy, MessageCircle, Printer } from "lucide-react";
import { toast } from "sonner";
import { Btn, Panel, Pill, SectionTitle, Segmented } from "@/components/kit";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { AGE_GROUPS, FILANESIA_MOMENTS, filterExerciseCatalog, type AgeGroup, type FilanesiaMoment } from "@/lib/filanesia";

type Plan = {
  id: string;
  author_user_id: string;
  title: string;
  age_group: AgeGroup;
  filanesia_moment: FilanesiaMoment;
  total_duration_minutes: number;
  clone_count: number;
  training_objective: string;
  phases: Array<{ type: string; title: string; duration_minutes: number; description: string }>;
  author_name?: string;
  author_license?: string;
};

export function CoachingExerciseCatalog({ tab = "public" }: { tab?: "public" | "mine" | "saved" }) {
  const [selectedTab, setSelectedTab] = useState(tab);
  const [age, setAge] = useState<AgeGroup | "all">("all");
  const [moment, setMoment] = useState<FilanesiaMoment | "all">("all");
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<Plan | null>(null);
  const [comment, setComment] = useState("");
  const queryClient = useQueryClient();

  const catalogQ = useQuery({
    queryKey: ["coaching-catalog", selectedTab],
    queryFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      let query = (supabase as any).from("coaching_session_plans").select("*").order("created_at", { ascending: false });
      if (selectedTab === "mine" && userId) query = query.eq("author_user_id", userId);
      if (selectedTab === "public") query = query.eq("visibility", "public").eq("publication_status", "published");
      if (selectedTab === "saved") {
        if (!userId) return [];
        const { data: bookmarks, error: bookmarkError } = await (supabase as any)
          .from("coaching_bookmarks")
          .select("item_id")
          .eq("user_id", userId)
          .eq("item_type", "session_plan");
        if (bookmarkError) throw bookmarkError;
        const ids = (bookmarks ?? []).map((item: { item_id: string }) => item.item_id);
        if (!ids.length) return [];
        query = query.in("id", ids);
      }
      const { data, error } = await query;
      if (error) throw error;
      const authorIds = [...new Set((data ?? []).map((item: Plan) => item.author_user_id))] as string[];
      let profiles: Array<{ id: string; display_name: string }> = [];
      let licenses: Array<{ coach_user_id: string; license_level?: string; kta_number?: string; full_name?: string }> = [];
      if (authorIds.length) {
        const [profilesResult, licensesResult] = await Promise.all([
          (supabase as any).from("profiles").select("id, display_name").in("id", authorIds),
          (supabase as any).from("coach_apssi_profiles").select("coach_user_id, full_name, kta_number").in("coach_user_id", authorIds),
        ]);
        profiles = profilesResult.data ?? [];
        licenses = licensesResult.data ?? [];
      }
      return (data ?? []).map((item: Plan) => ({
        ...item,
        author_name: licenses.find((license) => license.coach_user_id === item.author_user_id)?.full_name
          ?? profiles.find((profile) => profile.id === item.author_user_id)?.display_name
          ?? "Pelatih APSSI",
        author_license: licenses.find((license) => license.coach_user_id === item.author_user_id)?.kta_number ?? "Lisensi belum tercantum",
      })) as Plan[];
    },
  });

  const bookmarksQ = useQuery({
    queryKey: ["coaching-plan-bookmarks"],
    queryFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) return [];
      const { data, error } = await (supabase as any).from("coaching_bookmarks").select("item_id").eq("user_id", userData.user.id).eq("item_type", "session_plan");
      if (error) throw error;
      return (data ?? []).map((item: { item_id: string }) => item.item_id);
    },
  });

  const commentsQ = useQuery({
    queryKey: ["coaching-plan-comments", detail?.id],
    enabled: !!detail,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("coaching_comments").select("id, comment, created_at, user_id").eq("plan_id", detail!.id).order("created_at", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  const bookmark = useMutation({
    mutationFn: async (planId: string) => {
      const { data: userData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!userData.user) throw new Error("Autentikasi diperlukan.");
      const isSaved = (bookmarksQ.data ?? []).includes(planId);
      if (isSaved) {
        const { error } = await (supabase as any).from("coaching_bookmarks").delete().eq("user_id", userData.user.id).eq("item_type", "session_plan").eq("item_id", planId);
        if (error) throw error;
      } else {
        const { error } = await (supabase as any).from("coaching_bookmarks").insert({ user_id: userData.user.id, item_type: "session_plan", item_id: planId });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["coaching-plan-bookmarks"] });
      void queryClient.invalidateQueries({ queryKey: ["coaching-catalog", "saved"] });
    },
  });

  const clone = useMutation({
    mutationFn: async (planId: string) => {
      const { data, error } = await (supabase as any).rpc("clone_session_plan", { _source_id: planId });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast.success("Session plan disalin ke koleksi privat Anda.");
      void queryClient.invalidateQueries({ queryKey: ["coaching-catalog", "mine"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Duplikasi gagal."),
  });

  const addComment = useMutation({
    mutationFn: async () => {
      if (!detail || !comment.trim()) throw new Error("Komentar tidak boleh kosong.");
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error("Autentikasi diperlukan.");
      const { error } = await (supabase as any).from("coaching_comments").insert({ plan_id: detail.id, user_id: userData.user.id, comment: comment.trim() });
      if (error) throw error;
    },
    onSuccess: () => {
      setComment("");
      void queryClient.invalidateQueries({ queryKey: ["coaching-plan-comments", detail?.id] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Komentar gagal dikirim."),
  });

  const plans = useMemo(() => filterExerciseCatalog(catalogQ.data ?? [], age, moment, search), [catalogQ.data, age, moment, search]);

  return (
    <div>
      <Segmented
        className="mb-4"
        value={selectedTab}
        onChange={(value) => setSelectedTab(value as typeof selectedTab)}
        options={[
          { value: "public", label: "Semua Materi Publik" },
          { value: "mine", label: "Session Plan Saya" },
          { value: "saved", label: "Tersimpan" },
        ]}
      />

      <Panel className="mb-4">
        <div className="grid gap-3">
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari judul atau topik" className="h-10 w-full rounded-md border bg-background px-3 text-sm" />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setAge("all")} className="rounded-full border px-3 py-1.5 text-xs">Semua Usia</button>
            {Object.entries(AGE_GROUPS).map(([value, label]) => <button key={value} type="button" onClick={() => setAge(value as AgeGroup)} className="rounded-full border px-3 py-1.5 text-xs" title={label}>{value}</button>)}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setMoment("all")} className="rounded-full border px-3 py-1.5 text-xs">Semua Momen</button>
            {Object.entries(FILANESIA_MOMENTS).map(([value, label]) => <button key={value} type="button" onClick={() => setMoment(value as FilanesiaMoment)} className="rounded-full border px-3 py-1.5 text-xs">{label}</button>)}
          </div>
        </div>
      </Panel>

      {catalogQ.isLoading ? <p className="text-sm text-muted-foreground">Memuat katalog…</p> : catalogQ.isError ? <p className="text-sm text-destructive">Katalog gagal dimuat.</p> : !plans.length ? <Panel><p className="text-sm text-muted-foreground">Belum ada materi yang cocok.</p></Panel> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan) => (
            <article key={plan.id} className="rounded-lg border bg-card p-4">
              <Pill tone="pitch">{plan.age_group}</Pill>
              <h3 className="mt-3 font-semibold">{plan.title}</h3>
              <p className="mt-1 text-xs text-muted-foreground">{FILANESIA_MOMENTS[plan.filanesia_moment]} · {plan.total_duration_minutes} menit</p>
              <p className="mt-3 text-xs">{plan.author_name}<br /><span className="text-muted-foreground">{plan.author_license}</span></p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Btn size="sm" onClick={() => setDetail(plan)}>Buka Detail</Btn>
                <Btn size="sm" variant="outline" onClick={() => bookmark.mutate(plan.id)}><Bookmark className="h-3.5 w-3.5" />{(bookmarksQ.data ?? []).includes(plan.id) ? "Tersimpan" : "Simpan"}</Btn>
                <Btn size="sm" variant="outline" onClick={() => clone.mutate(plan.id)}><Copy className="h-3.5 w-3.5" />Duplikat</Btn>
              </div>
              <p className="mt-3 text-[11px] text-muted-foreground">{plan.clone_count ?? 0} kali disalin</p>
            </article>
          ))}
        </div>
      )}

      <Dialog open={!!detail} onOpenChange={(open) => { if (!open) setDetail(null); }}>
        <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
          {detail && (
            <>
              <DialogHeader><DialogTitle>{detail.title}</DialogTitle><DialogDescription>{detail.author_name} · {detail.author_license}</DialogDescription></DialogHeader>
              <p className="text-sm"><strong>Tujuan:</strong> {detail.training_objective}</p>
              <div className="space-y-2">{detail.phases?.map((phase) => <div key={phase.type} className="rounded-md border p-3"><Pill tone="pitch">{phase.duration_minutes} menit</Pill><p className="mt-2 text-sm font-semibold">{phase.title}</p><p className="mt-1 text-xs text-muted-foreground">{phase.description}</p></div>)}</div>
              <div><p className="mb-2 flex items-center gap-2 text-sm font-semibold"><MessageCircle className="h-4 w-4" />Diskusi Pelatih</p><div className="max-h-40 space-y-2 overflow-y-auto">{(commentsQ.data ?? []).map((item: { id: string; comment: string }) => <p key={item.id} className="rounded-md bg-muted px-3 py-2 text-xs">{item.comment}</p>)}</div><textarea value={comment} onChange={(event) => setComment(event.target.value)} rows={3} className="mt-3 w-full rounded-md border bg-background px-3 py-2 text-sm" placeholder="Bagikan masukan teknis lapangan" /></div>
              <DialogFooter><Btn variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" />Cetak</Btn><Btn disabled={addComment.isPending || !comment.trim()} onClick={() => addComment.mutate()}>Kirim Komentar</Btn></DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

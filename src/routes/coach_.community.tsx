import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, Flag, MessageSquare, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { Btn, PageHeader, Panel, Pill, Segmented } from "@/components/kit";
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
  createPost,
  createReply,
  fetchCategories,
  fetchCommunityPosts,
  fetchCommunityReplies,
  reportContent,
  toggleReaction,
  validateCommunityText,
  type CommunityPost,
} from "@/lib/apssi-community";

export const Route = createFileRoute("/coach_/community")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", search: { redirect: location.pathname } });
    return { user: data.user };
  },
  head: () => ({
    meta: [{ title: "Komunitas Pelatih · APSSI Connect" }, { name: "description", content: "Diskusi, metodologi, dan komunitas pelatih APSSI." }],
  }),
  component: CoachCommunityPage,
});

function CoachCommunityPage() {
  const queryClient = useQueryClient();
  const [categoryId, setCategoryId] = useState("all");
  const [feedTab, setFeedTab] = useState<"all" | "tactics" | "saved">("all");
  const [sort, setSort] = useState<"latest" | "popular">("latest");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [replyPostId, setReplyPostId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [reportPostId, setReportPostId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [reportNotes, setReportNotes] = useState("");
  const [form, setForm] = useState({ title: "", categoryId: "", tacticalNotes: "", content: "" });

  const categoriesQ = useQuery({
    queryKey: ["coach-community-categories"],
    queryFn: () => fetchCategories(supabase),
  });

  const postsQ = useQuery({
    queryKey: ["coach-community-posts", categoryId, sort, search, feedTab],
    queryFn: async () => {
      const posts = await fetchCommunityPosts(supabase, {
        categoryId: categoryId === "all" ? undefined : categoryId,
        sort,
        search,
      });
      if (feedTab === "tactics") {
        const tactics = (categoriesQ.data ?? []).find((category) => category.slug === "tactics");
        return tactics ? posts.filter((post) => post.category_id === tactics.id) : posts.filter((post) => Boolean(post.tactical_notes));
      }
      if (feedTab === "saved") {
        const { data: userData } = await supabase.auth.getUser();
        if (!userData.user) return [];
        const { data: reactions, error } = await (supabase as any)
          .from("coach_community_reactions")
          .select("post_id")
          .eq("user_id", userData.user.id)
          .eq("reaction_type", "bookmark")
          .not("post_id", "is", null);
        if (error) throw error;
        const ids = new Set((reactions ?? []).map((item: { post_id: string }) => item.post_id));
        return posts.filter((post) => ids.has(post.id));
      }
      return posts;
    },
  });

  const replyQueries = useQuery({
    queryKey: ["coach-community-replies", replyPostId],
    enabled: !!replyPostId,
    queryFn: () => fetchCommunityReplies(supabase, replyPostId!),
  });

  const createPostMutation = useMutation({
    mutationFn: () => {
      validateCommunityText(form.title, form.content, form.tacticalNotes);
      return createPost(supabase, {
        categoryId: form.categoryId,
        title: form.title,
        content: form.content,
        tacticalNotes: form.tacticalNotes,
      });
    },
    onSuccess: () => {
      toast.success("Topik diskusi berhasil dipublikasikan.");
      setCreateOpen(false);
      setForm({ title: "", categoryId: "", tacticalNotes: "", content: "" });
      void queryClient.invalidateQueries({ queryKey: ["coach-community-posts"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Topik gagal dibuat."),
  });

  const replyMutation = useMutation({
    mutationFn: () => createReply(supabase, { postId: replyPostId!, content: replyText }),
    onSuccess: () => {
      setReplyText("");
      void queryClient.invalidateQueries({ queryKey: ["coach-community-replies", replyPostId] });
      void queryClient.invalidateQueries({ queryKey: ["coach-community-posts"] });
      toast.success("Tanggapan dikirim.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Tanggapan gagal dikirim."),
  });

  const reactionMutation = useMutation({
    mutationFn: (input: { postId: string; reactionType: "upvote" | "bookmark" }) => toggleReaction(supabase, input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["coach-community-posts"] }),
    onError: (error) => toast.error(error instanceof Error ? error.message : "Reaksi gagal disimpan."),
  });

  const reportMutation = useMutation({
    mutationFn: () => reportContent(supabase, { postId: reportPostId!, reason: reportReason, notes: reportNotes }),
    onSuccess: () => {
      toast.success("Konten telah dilaporkan untuk ditinjau moderator.");
      setReportPostId(null);
      setReportReason("");
      setReportNotes("");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Pelaporan gagal dikirim."),
  });

  const categories = useMemo(() => categoriesQ.data ?? [], [categoriesQ.data]);

  return (
    <div>
      <PageHeader eyebrow="APSSI Connect" title="Komunitas Pelatih" />

      <Panel className="mb-4 border-warning/40 bg-warning/5">
        <p className="text-sm font-semibold text-warning">Peringatan Perlindungan Anak (Child Safeguarding)</p>
        <p className="mt-1 text-xs text-muted-foreground">Dilarang mencantumkan nama lengkap, NIK, nomor telepon, akun pribadi, atau identitas pemain muda. Gunakan kode/nomor internal yang tidak dapat mengidentifikasi anak.</p>
      </Panel>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Segmented
          className="lg:max-w-md"
          value={feedTab}
          onChange={(value) => setFeedTab(value as typeof feedTab)}
          options={[
            { value: "all", label: "Semua Diskusi" },
            { value: "tactics", label: "Taktik & Metodologi" },
            { value: "saved", label: "Tersimpan" },
          ]}
        />
        <Btn onClick={() => setCreateOpen(true)}><MessageSquare className="h-4 w-4" />Buat Topik Baru</Btn>
      </div>

      <div className="mb-4 grid gap-3 lg:grid-cols-[1fr_220px]">
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari judul atau isi diskusi" className="h-10 w-full rounded-md border bg-background px-3 text-sm" />
        <Segmented value={sort} onChange={(value) => setSort(value as typeof sort)} options={[{ value: "latest", label: "Terbaru" }, { value: "popular", label: "Populer" }]} />
      </div>

      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        <button type="button" onClick={() => setCategoryId("all")} className={`shrink-0 rounded-full border px-3 py-1.5 text-xs ${categoryId === "all" ? "border-primary bg-primary text-primary-foreground" : "bg-card"}`}>Semua kategori</button>
        {categories.map((category) => (
          <button key={category.id} type="button" onClick={() => setCategoryId(category.id)} className={`shrink-0 rounded-full border px-3 py-1.5 text-xs ${categoryId === category.id ? "border-primary bg-primary text-primary-foreground" : "bg-card"}`}>{category.name}</button>
        ))}
      </div>

      {postsQ.isLoading ? <p className="text-sm text-muted-foreground">Memuat diskusi…</p> : postsQ.isError ? <p className="text-sm text-destructive">Diskusi gagal dimuat.</p> : !postsQ.data?.length ? <Panel><p className="text-sm text-muted-foreground">Belum ada diskusi pada filter ini.</p></Panel> : (
        <div className="space-y-3">
          {postsQ.data.map((post) => (
            <CommunityPostCard
              key={post.id}
              post={post}
              categoryName={categories.find((category) => category.id === post.category_id)?.name ?? "Komunitas"}
              onUpvote={() => reactionMutation.mutate({ postId: post.id, reactionType: "upvote" })}
              onBookmark={() => reactionMutation.mutate({ postId: post.id, reactionType: "bookmark" })}
              onReply={() => setReplyPostId(post.id)}
              onReport={() => setReportPostId(post.id)}
            />
          ))}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Buat Topik Baru</DialogTitle><DialogDescription>Bagikan pengalaman teknis tanpa identitas pribadi pemain muda.</DialogDescription></DialogHeader>
          <div className="grid gap-3">
            <label className="text-xs font-semibold">Judul<input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} className="mt-1 h-10 w-full rounded-md border bg-background px-3" /></label>
            <label className="text-xs font-semibold">Kategori<select value={form.categoryId} onChange={(event) => setForm({ ...form, categoryId: event.target.value })} className="mt-1 h-10 w-full rounded-md border bg-background px-3"><option value="">Pilih kategori</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
            <label className="text-xs font-semibold">Catatan Taktik / Analisis Filanesia<textarea value={form.tacticalNotes} onChange={(event) => setForm({ ...form, tacticalNotes: event.target.value })} rows={3} className="mt-1 w-full rounded-md border bg-background px-3 py-2" /></label>
            <label className="text-xs font-semibold">Isi Diskusi<textarea value={form.content} onChange={(event) => setForm({ ...form, content: event.target.value })} rows={5} className="mt-1 w-full rounded-md border bg-background px-3 py-2" /></label>
          </div>
          <DialogFooter><Btn variant="outline" onClick={() => setCreateOpen(false)}>Batal</Btn><Btn disabled={createPostMutation.isPending || !form.categoryId} onClick={() => createPostMutation.mutate()}>Publikasikan</Btn></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!replyPostId} onOpenChange={(open) => { if (!open) setReplyPostId(null); }}>
        <DialogContent className="max-h-[92vh] overflow-y-auto"><DialogHeader><DialogTitle>Tanggapan Diskusi</DialogTitle><DialogDescription>Gunakan bahasa profesional dan hindari data anak.</DialogDescription></DialogHeader>
          <div className="max-h-56 space-y-2 overflow-y-auto">{replyQueries.data?.map((reply) => <p key={reply.id} className="rounded-md border px-3 py-2 text-sm">{reply.content}</p>)}</div>
          <textarea value={replyText} onChange={(event) => setReplyText(event.target.value)} rows={4} className="mt-3 w-full rounded-md border bg-background px-3 py-2 text-sm" placeholder="Tulis tanggapan teknis…" />
          <DialogFooter><Btn variant="outline" onClick={() => setReplyPostId(null)}>Tutup</Btn><Btn disabled={replyMutation.isPending || replyText.trim().length < 2} onClick={() => replyMutation.mutate()}>Kirim Tanggapan</Btn></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!reportPostId} onOpenChange={(open) => { if (!open) setReportPostId(null); }}>
        <DialogContent><DialogHeader><DialogTitle>Laporkan Konten</DialogTitle><DialogDescription>Pelaporan akan ditinjau oleh moderator APSSI.</DialogDescription></DialogHeader>
          <div className="grid gap-3"><label className="text-xs font-semibold">Alasan<input value={reportReason} onChange={(event) => setReportReason(event.target.value)} className="mt-1 h-10 w-full rounded-md border bg-background px-3" placeholder="Contoh: kebocoran identitas anak" /></label><label className="text-xs font-semibold">Catatan<textarea value={reportNotes} onChange={(event) => setReportNotes(event.target.value)} rows={3} className="mt-1 w-full rounded-md border bg-background px-3 py-2" /></label></div>
          <DialogFooter><Btn variant="outline" onClick={() => setReportPostId(null)}>Batal</Btn><Btn disabled={!reportReason.trim() || reportMutation.isPending} onClick={() => reportMutation.mutate()}>Kirim Pelaporan</Btn></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CommunityPostCard({ post, categoryName, onUpvote, onBookmark, onReply, onReport }: {
  post: CommunityPost;
  categoryName: string;
  onUpvote: () => void;
  onBookmark: () => void;
  onReply: () => void;
  onReport: () => void;
}) {
  return (
    <article className="rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-sm font-semibold">{post.author_name ?? "Pelatih APSSI"}</p><Pill tone="pitch">{post.author_license ?? "Pelatih APSSI"}</Pill></div>
        <div className="text-right"><Pill>{categoryName}</Pill><p className="mt-1 text-[11px] text-muted-foreground">{new Date(post.created_at).toLocaleString("id-ID")}</p></div>
      </div>
      <h2 className="mt-4 text-base font-bold">{post.title}</h2>
      <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{post.content}</p>
      {post.tactical_notes && <div className="mt-3 rounded-md border border-primary/20 bg-primary/5 p-3"><p className="text-xs font-semibold text-primary">Catatan Taktik / Filanesia</p><p className="mt-1 text-sm">{post.tactical_notes}</p></div>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Btn size="sm" variant="outline" onClick={onUpvote}><ThumbsUp className="h-3.5 w-3.5" />Upvote {post.upvote_count}</Btn>
        <Btn size="sm" variant="outline" onClick={onReply}><MessageSquare className="h-3.5 w-3.5" />Balas · {post.reply_count}</Btn>
        <Btn size="sm" variant="outline" onClick={onBookmark}><Bookmark className="h-3.5 w-3.5" />Simpan</Btn>
        <Btn size="sm" variant="outline" onClick={onReport}><Flag className="h-3.5 w-3.5" />Laporkan</Btn>
      </div>
    </article>
  );
}

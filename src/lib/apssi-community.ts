export type CommunityCategory = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  focus_area: string;
  icon: string | null;
  sort_order: number;
};

export type CommunityPost = {
  id: string;
  author_user_id: string;
  category_id: string;
  title: string;
  content: string;
  tactical_notes: string | null;
  tags: string[];
  is_pinned: boolean;
  is_locked: boolean;
  status: "published" | "hidden" | "flagged";
  upvote_count: number;
  reply_count: number;
  created_at: string;
  author_name?: string;
  author_license?: string | null;
};

export type CommunityReply = {
  id: string;
  post_id: string;
  author_user_id: string;
  parent_reply_id: string | null;
  content: string;
  status: "published" | "hidden";
  upvote_count: number;
  created_at: string;
  author_name?: string;
  author_license?: string | null;
};

export type CreatePostInput = {
  categoryId: string;
  title: string;
  content: string;
  tacticalNotes?: string;
  tags?: string[];
};

export type CreateReplyInput = {
  postId: string;
  content: string;
  parentReplyId?: string;
};

export type CommunityFilters = {
  categoryId?: string | undefined;
  sort?: "latest" | "popular" | undefined;
  search?: string | undefined;
};

export function getAuthorBadge(profile: {
  license_level?: string | null;
  license_number?: string | null;
  registration_status?: string | null;
} | null | undefined) {
  if (!profile) return "Pelatih APSSI";
  if (!profile.license_level) return "Pelatih APSSI";
  return `Lisensi ${profile.license_level.replaceAll("_", " ")}${profile.registration_status === "registered" ? " / Terdaftar" : ""}`;
}

export function validateCommunityText(title: string, content: string, tacticalNotes?: string) {
  if (title.trim().length < 5) throw new Error("Judul diskusi minimal 5 karakter.");
  if (content.trim().length < 10) throw new Error("Isi diskusi minimal 10 karakter.");

  const prohibited = /\b\d{16}\b|nik|nomor induk kependudukan|nomor telepon|@/i;
  const combined = `${content}\n${tacticalNotes ?? ""}`;
  if (prohibited.test(combined)) {
    throw new Error("Konten mengandung data pribadi atau informasi pelindung anak yang tidak boleh dipublikasikan.");
  }
}

export async function fetchCategories(supabaseClient: any): Promise<CommunityCategory[]> {
  const { data, error } = await supabaseClient
    .from("coach_community_categories")
    .select("id, name, slug, description, focus_area, icon, sort_order")
    .order("sort_order", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function fetchCommunityPosts(supabaseClient: any, filters: CommunityFilters = {}) {
  let query = supabaseClient
    .from("coach_community_posts")
    .select("*")
    .eq("status", "published");

  if (filters.categoryId) query = query.eq("category_id", filters.categoryId);
  if (filters.search?.trim()) query = query.or(`title.ilike.%${filters.search.trim()}%,content.ilike.%${filters.search.trim()}%`);
  query = filters.sort === "popular"
    ? query.order("upvote_count", { ascending: false }).order("created_at", { ascending: false })
    : query.order("is_pinned", { ascending: false }).order("created_at", { ascending: false });

  const { data, error } = await query;
  if (error) throw error;
  const posts = (data ?? []) as CommunityPost[];
  if (!posts.length) return posts;

  const authorIds = [...new Set(posts.map((post) => post.author_user_id))];
  const [{ data: profiles }, { data: coachProfiles }] = await Promise.all([
    supabaseClient.from("profiles").select("id, display_name").in("id", authorIds),
    supabaseClient.from("coach_apssi_profiles").select("coach_user_id, full_name, license_level, license_number, registration_status").in("coach_user_id", authorIds),
  ]);

  return posts.map((post) => {
    const profile = (profiles ?? []).find((item: { id: string }) => item.id === post.author_user_id);
    const coach = (coachProfiles ?? []).find((item: { coach_user_id: string }) => item.coach_user_id === post.author_user_id);
    return {
      ...post,
      author_name: coach?.full_name ?? profile?.display_name ?? "Pelatih APSSI",
      author_license: getAuthorBadge(coach ?? null),
    };
  });
}

export async function fetchCommunityReplies(supabaseClient: any, postId: string) {
  const { data, error } = await supabaseClient
    .from("coach_community_replies")
    .select("*")
    .eq("post_id", postId)
    .eq("status", "published")
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as CommunityReply[];
}

export async function createPost(supabaseClient: any, input: CreatePostInput) {
  validateCommunityText(input.title, input.content, input.tacticalNotes);
  const { data: userData, error: authError } = await supabaseClient.auth.getUser();
  if (authError) throw authError;
  if (!userData.user) throw new Error("Autentikasi diperlukan.");

  const { data, error } = await supabaseClient
    .from("coach_community_posts")
    .insert({
      author_user_id: userData.user.id,
      category_id: input.categoryId,
      title: input.title.trim(),
      content: input.content.trim(),
      tactical_notes: input.tacticalNotes?.trim() || null,
      tags: input.tags ?? [],
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as CommunityPost;
}

export async function createReply(supabaseClient: any, input: CreateReplyInput) {
  if (input.content.trim().length < 2) throw new Error("Tanggapan minimal 2 karakter.");
  if (/\b\d{16}\b|nik|nomor telepon|@/i.test(input.content)) {
    throw new Error("Tanggapan tidak boleh mencantumkan data pribadi atau identitas anak.");
  }
  const { data: userData, error: authError } = await supabaseClient.auth.getUser();
  if (authError) throw authError;
  if (!userData.user) throw new Error("Autentikasi diperlukan.");

  const { error } = await supabaseClient
    .from("coach_community_replies")
    .insert({
      post_id: input.postId,
      author_user_id: userData.user.id,
      parent_reply_id: input.parentReplyId ?? null,
      content: input.content.trim(),
    });
  if (error) throw error;
}

export async function toggleReaction(
  supabaseClient: any,
  input: { postId?: string; replyId?: string; reactionType: "upvote" | "bookmark" },
) {
  const { data: userData, error: authError } = await supabaseClient.auth.getUser();
  if (authError) throw authError;
  if (!userData.user) throw new Error("Autentikasi diperlukan.");
  if (!input.postId && !input.replyId) throw new Error("Target reaksi wajib dipilih.");

  let query = supabaseClient
    .from("coach_community_reactions")
    .select("id")
    .eq("user_id", userData.user.id)
    .eq("reaction_type", input.reactionType)
    .limit(1);
  if (input.postId) query = query.eq("post_id", input.postId).is("reply_id", null);
  if (input.replyId) query = query.eq("reply_id", input.replyId).is("post_id", null);
  const { data: existing } = await query;

  if (existing?.length) {
    const { error } = await supabaseClient
      .from("coach_community_reactions")
      .delete()
      .eq("id", existing[0].id);
    if (error) throw error;
    return false;
  }

  const { error } = await supabaseClient
    .from("coach_community_reactions")
    .insert({
      user_id: userData.user.id,
      post_id: input.postId ?? null,
      reply_id: input.replyId ?? null,
      reaction_type: input.reactionType,
    });
  if (error) throw error;
  return true;
}

export async function reportContent(
  supabaseClient: any,
  input: { postId?: string; replyId?: string; reason: string; notes?: string },
) {
  if (!input.reason.trim()) throw new Error("Alasan pelaporan wajib diisi.");
  if (!input.postId && !input.replyId) throw new Error("Konten yang dilaporkan wajib dipilih.");
  const { data: userData, error: authError } = await supabaseClient.auth.getUser();
  if (authError) throw authError;
  if (!userData.user) throw new Error("Autentikasi diperlukan.");

  const { error } = await supabaseClient
    .from("coach_community_reports")
    .insert({
      reporter_user_id: userData.user.id,
      post_id: input.postId ?? null,
      reply_id: input.replyId ?? null,
      reason: input.reason,
      notes: input.notes?.trim() || null,
    });
  if (error) throw error;
}

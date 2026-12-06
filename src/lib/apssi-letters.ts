import { supabase } from "@/integrations/supabase/client";

export type LetterType =
  | "sk_kepengurusan"
  | "surat_tugas"
  | "rekomendasi_lisensi"
  | "surat_edaran"
  | "notulen"
  | "lainnya";

export type ApssiLetterStatus = "draft" | "published" | "archived";

export type ApssiLetter = {
  id: string;
  chapter_id: string;
  letter_number: string;
  title: string;
  letter_type: LetterType;
  recipient: string | null;
  issue_date: string;
  document_path: string | null;
  signer_name: string;
  signer_position: string;
  status: ApssiLetterStatus;
  created_by: string;
  created_at: string;
};

export type CreateApssiLetterInput = {
  chapter_id: string;
  letter_number: string;
  title: string;
  letter_type: LetterType;
  recipient?: string;
  issue_date: string;
  document_path?: string;
  signer_name: string;
  signer_position: string;
  status?: ApssiLetterStatus;
};

export const LETTER_TYPES: Array<{ value: LetterType; label: string }> = [
  { value: "sk_kepengurusan", label: "SK Kepengurusan" },
  { value: "surat_tugas", label: "Surat Tugas" },
  { value: "rekomendasi_lisensi", label: "Rekomendasi Lisensi" },
  { value: "surat_edaran", label: "Surat Edaran" },
  { value: "notulen", label: "Notulen" },
  { value: "lainnya", label: "Lainnya" },
];

export function assertApssiLetterInput(input: CreateApssiLetterInput) {
  if (!LETTER_TYPES.some((item) => item.value === input.letter_type)) {
    throw new Error("Jenis surat tidak valid.");
  }
  if (!input.letter_number.trim() || !input.title.trim() || !input.signer_name.trim() || !input.signer_position.trim()) {
    throw new Error("Nomor, judul, penandatangan, dan jabatan surat wajib diisi.");
  }
}

export async function fetchChapterLetters(chapterId: string) {
  if (!chapterId) return [];
  const { data, error } = await (supabase as any)
    .from("apssi_letters")
    .select("*")
    .eq("chapter_id", chapterId)
    .order("issue_date", { ascending: false });
  if (error) throw error;
  return (data ?? []) as ApssiLetter[];
}

export async function createApssiLetter(input: CreateApssiLetterInput) {
  assertApssiLetterInput(input);
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!userData.user) throw new Error("Autentikasi diperlukan.");

  const { data, error } = await (supabase as any)
    .from("apssi_letters")
    .insert({
      ...input,
      letter_number: input.letter_number.trim(),
      title: input.title.trim(),
      recipient: input.recipient?.trim() || null,
      signer_name: input.signer_name.trim(),
      signer_position: input.signer_position.trim(),
      status: input.status ?? "published",
      created_by: userData.user.id,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as ApssiLetter;
}

export async function uploadLetterDocument(chapterId: string, file: File) {
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!userData.user) throw new Error("Autentikasi diperlukan.");
  const safeName = file.name.replace(/[^a-zA-Z0-9._\-]/g, "_");
  const path = `${chapterId}/${userData.user.id}/${Date.now()}_${safeName}`;
  const { error } = await supabase.storage.from("apssi-documents").upload(path, file, { upsert: false });
  if (error) throw error;
  return path;
}

export async function uploadOfficialSkDocument(chapterId: string, file: File): Promise<string> {
  if (!chapterId) throw new Error("Wilayah kepengurusan wajib dipilih.");
  const safeName = file.name.replace(/[^a-zA-Z0-9._\-]/g, "_");
  const path = `${chapterId}/officials/${Date.now()}_${safeName}`;
  const { error } = await supabase.storage.from("apssi-documents").upload(path, file, { upsert: false });
  if (error) throw error;
  return path;
}

export async function getLetterSignedUrl(path: string) {
  const { data, error } = await supabase.storage.from("apssi-documents").createSignedUrl(path, 300);
  if (error) throw error;
  if (!data.signedUrl) throw new Error("Dokumen surat tidak tersedia.");
  return data.signedUrl;
}

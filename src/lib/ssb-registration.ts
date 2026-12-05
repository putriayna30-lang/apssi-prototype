import { supabase } from "@/integrations/supabase/client";

export type RegisterClubInput = {
  name: string;
  city: string;
  contact_name: string;
  contact_phone: string;
  address?: string | null;
  founded_year?: number | null;
  legal_entity_type?: string;
  registration_number?: string | null;
  document_url?: string | null;
  logo_url?: string | null;
};

export type ResubmitDocsInput = {
  club_id: string;
  registration_number: string;
  document_url: string;
  notes?: string | null;
};

export function assertRegisterClubPayload(payload: RegisterClubInput) {
  if (!payload.name.trim()) throw new Error("Nama SSB wajib diisi.");
  if (!payload.city.trim()) throw new Error("Kota/Kabupaten wajib diisi.");
  if (!payload.contact_name.trim()) throw new Error("Nama penanggung jawab wajib diisi.");
  if (!payload.contact_phone.trim()) throw new Error("Nomor WhatsApp resmi wajib diisi.");
}

export function canResubmitClubDocs(role: string | null | undefined, applicantUserId: string | null | undefined, userId: string) {
  return role === "admin" || role === "owner" || applicantUserId === userId;
}

export async function uploadClubDocument(file: File, userId: string) {
  const safeName = file.name.replace(/[^a-zA-Z0-9._\-]/g, "_");
  const path = `${userId}/${Date.now()}_${safeName}`;
  const { error } = await supabase.storage.from("club-documents").upload(path, file, {
    cacheControl: "3600",
    upsert: false,
  });
  if (error) throw error;
  return path;
}

export async function getClubDocumentSignedUrl(path: string) {
  const { data, error } = await supabase.storage
    .from("club-documents")
    .createSignedUrl(path, 300);
  if (error) throw error;
  if (!data.signedUrl) throw new Error("URL dokumen tidak tersedia.");
  return data.signedUrl;
}

export async function registerClub(payload: RegisterClubInput) {
  assertRegisterClubPayload(payload);
  const { data, error } = await (supabase as any).rpc("register_club_application", {
    _name: payload.name.trim(),
    _city: payload.city.trim(),
    _contact_name: payload.contact_name.trim(),
    _contact_phone: payload.contact_phone.trim(),
    _address: payload.address?.trim() || null,
    _founded_year: payload.founded_year ?? null,
    _legal_entity_type: payload.legal_entity_type ?? "Perkumpulan",
    _registration_number: payload.registration_number?.trim() || null,
    _document_url: payload.document_url?.trim() || null,
    _logo_url: payload.logo_url?.trim() || null,
  });
  if (error) throw error;
  return data as { club_id: string; name: string; status: string };
}

export async function resubmitClubDocs(payload: ResubmitDocsInput) {
  if (!payload.registration_number.trim()) throw new Error("Nomor registrasi wajib diisi.");
  if (!payload.document_url.trim()) throw new Error("Dokumen legalitas wajib diunggah.");
  const { error } = await (supabase as any).rpc("resubmit_club_verification", {
    _club_id: payload.club_id,
    _registration_number: payload.registration_number.trim(),
    _document_url: payload.document_url.trim(),
    _notes: payload.notes?.trim() || null,
  });
  if (error) throw error;
}

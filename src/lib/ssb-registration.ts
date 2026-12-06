import { supabase } from "@/integrations/supabase/client";
import { getSecureSignedUrl } from "@/lib/storage-security";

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

export type VerifiedClubMatch = {
  club_code: string;
  name: string;
  city: string;
};

export type ClubJoinRequestRow = {
  id: string;
  requester_user_id: string;
  requester_email: string;
  requested_role: "admin" | "staff" | "coach";
  created_at: string;
};

type ClubJoinRpcClient = {
  rpc: (
    functionName: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

const clubJoinRpc = supabase as unknown as ClubJoinRpcClient;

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
  return getSecureSignedUrl("club-documents", path);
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

export async function searchVerifiedClub(clubCode: string): Promise<VerifiedClubMatch | null> {
  const { data, error } = await clubJoinRpc.rpc("search_verified_clubs", {
    p_club_code: clubCode.trim().toUpperCase(),
  });
  if (error) throw error;
  const match = Array.isArray(data) ? data[0] : null;
  return match && typeof match === "object" ? (match as VerifiedClubMatch) : null;
}

export async function requestClubMembership(clubCode: string) {
  const { data, error } = await clubJoinRpc.rpc("request_club_membership", {
    p_club_code: clubCode.trim().toUpperCase(),
    p_requested_role: "admin",
  });
  if (error) throw error;
  return data as { status: "pending" | "already_member"; request_id?: string };
}

export async function acceptClubInvitation(token: string) {
  const { data, error } = await clubJoinRpc.rpc("accept_club_invitation", {
    p_token: token.trim(),
  });
  if (error) throw error;
  return data as { club_id: string; club_name: string; role: string; status: "accepted" };
}

export async function createClubInvitation(
  clubId: string,
  invitedEmail: string,
  invitedRole: "admin" | "staff" | "coach",
) {
  const { data, error } = await clubJoinRpc.rpc("create_club_invitation", {
    p_club_id: clubId,
    p_invited_email: invitedEmail.trim(),
    p_invited_role: invitedRole,
  });
  if (error) throw error;
  return data as { token: string; expires_at: string };
}

export async function reviewClubMembershipRequest(
  requestId: string,
  decision: "approved" | "rejected",
  note?: string,
) {
  const { error } = await clubJoinRpc.rpc("review_club_membership_request", {
    p_request_id: requestId,
    p_decision: decision,
    p_note: note?.trim() || null,
  });
  if (error) throw error;
}

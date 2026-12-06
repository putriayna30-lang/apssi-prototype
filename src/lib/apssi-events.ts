import { supabase } from "@/integrations/supabase/client";

export type ApssiEvent = {
  id: string;
  chapter_id: string;
  title: string;
  slug: string | null;
  event_type: "coaching_clinic" | "workshop" | "seminar" | "kursus_lisensi" | "gathering" | "turnamen_asosiasi";
  category: string | null;
  instructor_name: string | null;
  venue: string;
  start_date: string;
  end_date: string;
  quota: number;
  registered_count: number;
  fee_type: "free" | "paid";
  fee_amount: number;
  cpd_points: number;
  status: "draft" | "open" | "ongoing" | "completed" | "cancelled";
  banner_url: string | null;
  created_by: string;
  created_at: string;
};

export type EventRegistration = {
  id: string;
  event_id: string;
  user_id: string;
  ticket_number: string;
  qr_token: string;
  registration_status: "registered" | "attended" | "cancelled";
  payment_status: "free" | "pending" | "paid" | "refunded";
  attended_at: string | null;
  notes: string | null;
  created_at: string;
  apssi_events?: ApssiEvent;
};

export type CoachCpdSummary = {
  totalPoints: number;
  targetPoints: number;
  completionPercent: number;
  records: Array<{
    id: string;
    event_id: string;
    event_title: string;
    cpd_points: number;
    completion_date: string;
  }>;
  certificates: ApssiCertificate[];
  registrations: EventRegistration[];
};

export type ApssiCertificate = {
  certificate_no: string;
  recipient_name: string;
  title: string;
  cpd_points: number;
  issue_date: string;
  status: "active" | "revoked";
  verification_token?: string;
  chapter_name?: string;
  event_venue?: string;
};

export function assertApssiEventInput(input: { title: string; venue: string; start_date: string; end_date: string; quota: number; cpd_points: number }) {
  if (!input.title.trim()) throw new Error("Nama kegiatan wajib diisi.");
  if (!input.venue.trim()) throw new Error("Lokasi kegiatan wajib diisi.");
  if (!input.start_date || !input.end_date) throw new Error("Tanggal mulai dan selesai wajib diisi.");
  if (new Date(input.end_date) < new Date(input.start_date)) throw new Error("Tanggal selesai tidak boleh sebelum tanggal mulai.");
  if (!Number.isInteger(input.quota) || input.quota < 0) throw new Error("Kuota event tidak valid.");
  if (!Number.isInteger(input.cpd_points) || input.cpd_points < 0) throw new Error("Poin CPD tidak valid.");
}

export type ApssiEventFilters = {
  chapterId?: string;
  status?: ApssiEvent["status"];
  type?: ApssiEvent["event_type"];
  search?: string;
};

export async function fetchUpcomingApssiEvents(filters: ApssiEventFilters = {}) {
  let query = (supabase as any)
    .from("apssi_events")
    .select("*")
    .in("status", ["open", "ongoing", "completed"])
    .or(`status.eq.completed,end_date.gte.${new Date().toISOString()}`)
    .order("start_date", { ascending: true });
  if (filters.chapterId) query = query.eq("chapter_id", filters.chapterId);
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.type) query = query.eq("event_type", filters.type);
  if (filters.search?.trim()) query = query.ilike("title", `%${filters.search.trim()}%`);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as ApssiEvent[];
}

export async function fetchEventDetails(eventId: string) {
  const { data, error } = await (supabase as any).from("apssi_events").select("*").eq("id", eventId).single();
  if (error) throw error;
  return data as ApssiEvent;
}

export async function registerForEvent(eventId: string, _coachUserId: string) {
  const { data, error } = await (supabase as any).rpc("register_apssi_event", { p_event_id: eventId });
  if (error) throw error;
  return data as { registration_id: string; event_id: string; ticket_number: string; qr_token: string; payment_status: string };
}

export async function checkInEventParticipant(eventId: string, qrToken: string) {
  const { data, error } = await (supabase as any).rpc("check_in_event_participant", {
    p_event_id: eventId,
    p_qr_token: qrToken,
  });
  if (error) throw error;
  return data as { registration_id: string; event_id: string; participant_name: string; status: string; attended_at: string };
}

export async function fetchCoachCpdSummary(coachUserId: string): Promise<CoachCpdSummary> {
  const [{ data: records, error: recordsError }, { data: certificates, error: certificatesError }, { data: registrations, error: registrationsError }] = await Promise.all([
    (supabase as any).from("coach_cpd_records").select("id, event_id, event_title, cpd_points, completion_date").eq("coach_user_id", coachUserId).order("completion_date", { ascending: false }),
    (supabase as any).from("apssi_certificates").select("certificate_no, recipient_name, title, cpd_points, issue_date, status, verification_token").eq("user_id", coachUserId).order("issue_date", { ascending: false }),
    (supabase as any).from("apssi_event_registrations").select("*, apssi_events(*)").eq("user_id", coachUserId).order("created_at", { ascending: false }),
  ]);
  if (recordsError) throw recordsError;
  if (certificatesError) throw certificatesError;
  if (registrationsError) throw registrationsError;

  const totalPoints = (records ?? []).reduce((sum: number, record: { cpd_points: number }) => sum + (record.cpd_points ?? 0), 0);
  const targetPoints = 30;
  return {
    totalPoints,
    targetPoints,
    completionPercent: Math.min(100, Math.round((totalPoints / targetPoints) * 100)),
    records: records ?? [],
    certificates: certificates ?? [],
    registrations: registrations ?? [],
  } as CoachCpdSummary;
}

export async function verifyApssiCertificateByToken(token: string) {
  if (!token.trim()) throw new Error("Token sertifikat wajib diisi.");
  const { data, error } = await (supabase as any).rpc("verify_apssi_certificate", { p_token: token.trim() });
  if (error) throw error;
  if (!data) throw new Error("Sertifikat tidak ditemukan.");
  return data as ApssiCertificate;
}

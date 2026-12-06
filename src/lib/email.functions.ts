import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import {
  renderKtaStatusEmail,
  renderParentClaimApprovedEmail,
  renderSignupConfirmationPreview,
} from "@/lib/email-templates";

const emailSchema = z.string().trim().email().max(254);

async function hasEmailManagerAccess(supabase: SupabaseClient<Database>, userId: string) {
  const [{ data: isAdmin, error: adminError }, { data: official, error: officialError }] =
    await Promise.all([
      supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
      supabase
        .from("apssi_officials")
        .select("id")
        .eq("user_id", userId)
        .eq("status", "active")
        .limit(1)
        .maybeSingle(),
    ]);
  if (adminError || officialError)
    throw new Error("Hak akses pengiriman email tidak dapat diverifikasi.");
  return Boolean(isAdmin || official);
}

async function requireEmailManager(supabase: SupabaseClient<Database>, userId: string) {
  if (!(await hasEmailManagerAccess(supabase, userId))) {
    throw new Error("Hanya admin atau pengurus APSSI aktif yang dapat mengirim email ini.");
  }
}

async function requireClubManager(
  supabase: SupabaseClient<Database>,
  userId: string,
  clubId: string,
) {
  const { data: membership, error } = await supabase
    .from("club_members")
    .select("id")
    .eq("club_id", clubId)
    .eq("user_id", userId)
    .in("role", ["owner", "admin", "staff"])
    .maybeSingle();
  if (error) throw new Error("Keanggotaan pengurus SSB tidak dapat diverifikasi.");
  if (!membership)
    throw new Error("Hanya pengurus SSB terkait yang dapat mengirim notifikasi ini.");
}

const testEmailInput = z.object({ to: emailSchema });

export const sendTestEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => testEmailInput.parse(data))
  .handler(async ({ data, context }) => {
    await requireEmailManager(context.supabase, context.userId);
    const { sendTransactionalEmail } = await import("@/lib/mailer.server");
    const preview = renderSignupConfirmationPreview("https://apssi.id/auth");
    await sendTransactionalEmail({ to: data.to, ...preview });
    return { ok: true as const, message: "Email uji berhasil dikirim." };
  });

const ktaEmailInput = z.object({
  to: emailSchema,
  coachName: z.string().trim().min(1).max(120),
  status: z.enum(["approved", "rejected"]),
  registrationNumber: z.string().trim().min(1).max(80),
  validUntil: z.string().trim().max(80).optional(),
  chapterStatus: z.string().trim().max(100).optional(),
  rejectionReason: z.string().trim().max(500).optional(),
  nextSteps: z.string().trim().min(1).max(1000),
});

export const sendKtaStatusEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => ktaEmailInput.parse(data))
  .handler(async ({ data, context }) => {
    await requireEmailManager(context.supabase, context.userId);
    const { sendTransactionalEmail } = await import("@/lib/mailer.server");
    const message = renderKtaStatusEmail(data);
    await sendTransactionalEmail({ to: data.to, ...message });
    return { ok: true as const, message: "Notifikasi status KTA berhasil dikirim." };
  });

const parentClaimInput = z.object({
  clubId: z.string().uuid(),
  to: emailSchema,
  guardianName: z.string().trim().min(1).max(120),
  childName: z.string().trim().min(1).max(120),
  clubName: z.string().trim().min(1).max(160),
});

export const sendParentClaimApprovedEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => parentClaimInput.parse(data))
  .handler(async ({ data, context }) => {
    if (!(await hasEmailManagerAccess(context.supabase, context.userId))) {
      await requireClubManager(context.supabase, context.userId, data.clubId);
    }
    const { sendTransactionalEmail } = await import("@/lib/mailer.server");
    const message = renderParentClaimApprovedEmail(data);
    await sendTransactionalEmail({ to: data.to, ...message });
    return { ok: true as const, message: "Notifikasi penautan profil berhasil dikirim." };
  });

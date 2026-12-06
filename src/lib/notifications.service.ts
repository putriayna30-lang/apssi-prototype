import { supabase } from "@/integrations/supabase/client";

export type NotificationType =
  | "NOTIF_PARENT_CLAIM_APPROVED"
  | "NOTIF_SCOUT_CONTACT_REQUEST"
  | "NOTIF_KTA_STATUS_CHANGED"
  | "NOTIF_FINE_DUE_WARNING";

export type DispatchNotificationInput = {
  recipientUserId: string;
  type: NotificationType;
  title: string;
  message: string;
  actionUrl?: string;
  metadata?: Record<string, unknown>;
};

export async function dispatchNotification({
  recipientUserId,
  type,
  title,
  message,
  actionUrl,
  metadata = {},
}: DispatchNotificationInput): Promise<string> {
  const { data, error } = await (supabase as any).rpc("dispatch_notification", {
    p_recipient_user_id: recipientUserId,
    p_type: type,
    p_title: title,
    p_message: message,
    p_action_url: actionUrl ?? null,
    p_metadata: metadata,
  });
  if (error) throw error;
  if (typeof data !== "string") throw new Error("Notifikasi tidak berhasil disimpan.");

  const webhookUrl = import.meta.env["VITE_NOTIFICATION_WEBHOOK_URL"] as string | undefined;
  if (webhookUrl) {
    void fetch(webhookUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        id: data,
        recipientUserId,
        type,
        title,
        message,
        actionUrl: actionUrl ?? null,
        metadata,
      }),
    }).catch(() => undefined);
  }

  return data;
}
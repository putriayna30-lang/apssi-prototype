import { createFileRoute } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { History, Plus } from "lucide-react";
import { toast } from "sonner";
import { Btn, PageHeader, Panel, Pill, SectionTitle, Segmented, Stat, Switch } from "@/components/kit";
import { ParentLinkClaim } from "@/components/parent-link-claim";
import { useLinkedPlayers, useSessionUserId } from "@/components/player-record";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/parent_/consent")({
  head: () => ({
    meta: [
      { title: "Izin & Privasi Anak · BolaID" },
      {
        name: "description",
        content: "Kendalikan siapa yang boleh melihat data anak dan lihat jejak aksesnya.",
      },
      { property: "og:title", content: "Izin & Privasi Anak · BolaID" },
      {
        property: "og:description",
        content: "Kendalikan siapa yang boleh melihat data anak dan lihat jejak aksesnya.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ConsentPage,
});

type ConsentField = "scouting_allowed" | "media_allowed" | "medical_share_allowed";
type Consent = Record<ConsentField, boolean>;
const db = supabase;
const purposes: { field: ConsentField; label: string; sub: string }[] = [
  {
    field: "scouting_allowed",
    label: "Scouting",
    sub: "Scout terverifikasi dapat melihat profil ringkas",
  },
  {
    field: "media_allowed",
    label: "Foto & media",
    sub: "Foto dan video dapat dibagikan untuk kegiatan sepak bola",
  },
  {
    field: "medical_share_allowed",
    label: "Data medis",
    sub: "Dibagikan hanya kepada pihak berwenang saat diperlukan",
  },
];
const defaultConsent: Consent & { updated_at: string | null } = {
  scouting_allowed: false,
  media_allowed: true,
  medical_share_allowed: true,
  updated_at: null,
};

function ConsentPage() {
  const userId = useSessionUserId();
  const queryClient = useQueryClient();
  const childrenQ = useLinkedPlayers(userId, "parent");
  const children = childrenQ.data ?? [];
  const [selectedId, setSelectedId] = useState("");
  const child = children.find((c) => c.id === selectedId) ?? children[0];

  const consentQ = useQuery({
    queryKey: ["player-consent", child?.id],
    enabled: !!userId && !!child,
    queryFn: async () => {
      const { data, error } = await db
        .from("player_consents")
        .select("scouting_allowed, media_allowed, medical_share_allowed, updated_at")
        .eq("player_id", child!.id)
        .maybeSingle();
      if (error) throw error;
      return data ?? defaultConsent;
    },
  });

  const auditQ = useQuery({
    queryKey: ["player-consent-audit", child?.id],
    enabled: !!userId && !!child,
    queryFn: async () => {
      const { data, error } = await db
        .from("player_consent_audit")
        .select("id, actor_id, action, details, created_at")
        .eq("player_id", child!.id)
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return data;
    },
  });

  const saveConsent = useMutation({
    mutationFn: async ({ field, value }: { field: ConsentField; value: boolean }) => {
      if (!userId || !child) throw new Error("Akun wali tidak tersedia.");
      const { error } = await db.from("player_consents").upsert(
        {
          player_id: child.id,
          parent_id: userId,
          [field]: value,
          updated_at: new Date().toISOString(),
        } as { player_id: string; parent_id: string; updated_at: string } & Partial<Record<ConsentField, boolean>>,
        { onConflict: "player_id" },
      );
      if (error) throw error;
      return { field, value };
    },
    onSuccess: ({ field, value }) => {
      const label = purposes.find((purpose) => purpose.field === field)?.label ?? "Izin";
      toast.success(`${label} ${value ? "diizinkan" : "dimatikan"}`, {
        description: `Perubahan untuk ${child?.full_name} tersimpan.`,
      });
      void queryClient.invalidateQueries({ queryKey: ["player-consent", child?.id] });
      void queryClient.invalidateQueries({ queryKey: ["player-consent-audit", child?.id] });
    },
    onError: () => toast.error("Izin gagal disimpan. Coba lagi."),
  });

  if (userId === null) {
    return (
      <Panel>
        <p className="text-sm">Masuk untuk mengelola izin dan privasi anak.</p>
        <Link
          to="/auth"
          search={{ redirect: "/parent/consent" }}
          className="mt-3 inline-block text-sm font-semibold underline"
        >
          Masuk ke BolaID
        </Link>
      </Panel>
    );
  }

  if (userId === undefined || childrenQ.isLoading) {
    return <p className="text-sm text-muted-foreground">Memuat data anak…</p>;
  }

  if (childrenQ.isError) {
    return (
      <p className="text-sm text-destructive">
        Data anak gagal dimuat. Muat ulang halaman untuk mencoba kembali.
      </p>
    );
  }

  if (!child) {
    return (
      <div>
        <PageHeader eyebrow="Guardian consent" title="Izin & Privasi Anak" />
        <Panel className="mb-4 border-primary/20 bg-primary/[0.04]">
          <SectionTitle eyebrow="Hak wali murid" title="Kelola privasi anak setelah verifikasi" />
          <p className="mt-2 text-sm text-muted-foreground">
            Ajukan penautan dengan Football ID dan tanggal lahir anak. Setelah admin SSB
            memverifikasi data, Anda dapat mengatur izin scouting, media, dan privasi dari sini.
          </p>
          <a href="#parent-link-claim-form" className="mt-4 inline-flex">
            <Btn type="button" variant="signal">
              <Plus className="h-4 w-4" /> Tautkan Profil Anak Sekarang
            </Btn>
          </a>
        </Panel>
        {userId && <ParentLinkClaim userId={userId} />}
      </div>
    );
  }

  const consent = consentQ.data ?? defaultConsent;
  const audit = auditQ.data ?? [];
  const latestAuditAt = audit[0]?.created_at ?? consent.updated_at;
  const activeCount = purposes.filter((purpose) => consent[purpose.field]).length;
  const eventLabel = (entry: { action: string }) =>
    entry.action === "consent.updated" ? "Izin privasi diperbarui" : "Profil pemain diakses";

  return (
    <div>
      <PageHeader eyebrow="Guardian consent" title="Izin & Privasi Anak">
        <p className="mt-2 max-w-xl text-sm text-muted-foreground">
          Data milik anak dan keluarga. Anda yang menentukan siapa boleh melihat, dan bisa
          mencabutnya kapan saja.
        </p>
      </PageHeader>

      {children.length > 1 && (
        <Segmented
          className="mb-4 max-w-sm"
          value={child.id}
          onChange={setSelectedId}
          options={children.map((c) => ({ value: c.id, label: `${c.full_name} · ${c.category}` }))}
        />
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Izin aktif" value={`${activeCount}/${purposes.length}`} />
        <Stat label="Scouting" value={consent.scouting_allowed ? "Ya" : "Tidak"} />
        <Stat label="Media" value={consent.media_allowed ? "Ya" : "Tidak"} />
        <Stat
          label="Riwayat"
          value={audit.length}
          sub={
            latestAuditAt
              ? `Terakhir ${new Date(latestAuditAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}`
              : "Belum ada audit"
          }
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel>
          <SectionTitle eyebrow={child.full_name} title="Siapa boleh melihat" />
          {consentQ.isLoading && <p className="py-3 text-sm text-muted-foreground">Memuat izin…</p>}
          {consentQ.isError && <p className="py-3 text-sm text-destructive">Izin gagal dimuat.</p>}
          {consentQ.data && (
            <ul className="divide-y">
              {purposes.map((purpose) => (
                <li key={purpose.field} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{purpose.label}</p>
                    <p className="text-xs text-muted-foreground">{purpose.sub}</p>
                    {saveConsent.isPending && saveConsent.variables?.field === purpose.field && (
                      <p role="status" className="mt-1 text-xs text-primary">Menyimpan…</p>
                    )}
                  </div>
                  <Switch
                    label={purpose.label}
                    checked={consent[purpose.field]}
                    disabled={saveConsent.isPending}
                    onChange={(value) => saveConsent.mutate({ field: purpose.field, value })}
                  />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel>
          <SectionTitle eyebrow="Preferensi aktif" title="Ringkasan izin" />
          <ul className="space-y-3 text-sm">
            {purposes.map((purpose) => (
              <li
                key={purpose.field}
                className="flex items-center justify-between gap-3 border-b pb-3 last:border-0 last:pb-0"
              >
                <span>{purpose.label}</span>
                <Pill tone={consent[purpose.field] ? "success" : "neutral"}>
                  {consent[purpose.field] ? "Diizinkan" : "Dimatikan"}
                </Pill>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-muted-foreground">
            Izin dapat diperbarui kapan saja dan hanya berlaku untuk {child.full_name}.
          </p>
        </Panel>

        <Panel className="lg:col-span-2">
          <SectionTitle
            eyebrow="Audit trail"
            title="Jejak akses"
            action={<History className="h-4 w-4 text-muted-foreground" />}
          />
          <ul className="divide-y">
            {audit.map((entry) => (
              <li key={entry.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{eventLabel(entry)}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {typeof (entry.details as { actor_name?: unknown } | null)?.actor_name === "string"
                      ? String((entry.details as { actor_name: string }).actor_name)
                      : entry.actor_id
                        ? `Akun ${entry.actor_id.slice(0, 8)}`
                        : "Sistem"}
                  </p>
                </div>
                <span className="font-mono text-xs text-muted-foreground">
                  {new Date(entry.created_at).toLocaleString("id-ID", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </span>
              </li>
            ))}
            {auditQ.isLoading && (
              <li className="py-3 text-sm text-muted-foreground">Memuat riwayat…</li>
            )}
            {auditQ.isError && (
              <li className="py-3 text-sm text-destructive">Riwayat audit gagal dimuat.</li>
            )}
            {!auditQ.isLoading && !auditQ.isError && audit.length === 0 && (
              <li className="py-3 text-sm text-muted-foreground">
                Belum ada aktivitas privasi yang tercatat.
              </li>
            )}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

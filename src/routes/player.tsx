import { createFileRoute } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Btn, PageHeader, Panel, Pill, SectionTitle, Segmented } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import type { PlayerSuspensionStatus } from "@/lib/discipline";
import { getSuspensionNotice } from "@/lib/lineup-suspension";
import {
  JourneyPanel,
  PassportFromRecord,
  RaportPanel,
  RecordStats,
  MatchEvaluationPanel,
  CertificatePanel,
  useLinkedPlayers,
  usePlayerRecord,
  useSessionUserId,
} from "@/components/player-record";

export const Route = createFileRoute("/player")({
  head: () => ({
    meta: [
      { title: "Football Passport Digital · BolaID" },
      {
        name: "description",
        content:
          "Football ID, perjalanan, perkembangan, dan riwayat pertandingan pemain dalam satu passport digital.",
      },
      { property: "og:title", content: "Football Passport · BolaID" },
      {
        property: "og:description",
        content:
          "Identitas sepak bola seumur hidup: riwayat SSB, turnamen, dan perkembangan pemain.",
      },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PlayerPage,
});

function PlayerPage() {
  const uid = useSessionUserId();
  const links = useLinkedPlayers(uid, "self");
  const mine = links.data?.[0];
  if (uid === undefined || links.isLoading) {
    return (
      <Panel aria-busy="true">
        <p className="animate-pulse text-sm text-muted-foreground">Memuat paspor sepak bola…</p>
      </Panel>
    );
  }
  if (links.isError) {
    return (
      <Panel className="space-y-3">
        <p role="alert" className="text-sm text-destructive">
          Tautan pemain gagal dimuat.
        </p>
        <Btn variant="outline" onClick={() => void links.refetch()}>
          Muat ulang
        </Btn>
      </Panel>
    );
  }
  if (mine) return <RealPlayer playerId={mine.id} />;
  if (!uid) {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <PageHeader eyebrow="Football Passport" title="Football Passport Digital" />
        <Panel className="space-y-4">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Identitas resmi dan rekam jejak atlet sepak bola usia muda seumur hidup. Masuk dengan
            akun terdaftar untuk melihat paspor, riwayat turnamen, raport perkembangan, dan
            sertifikat resmi.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/auth"
              search={{ intent: "player", redirect: "/player" }}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90"
            >
              Masuk ke Akun Pemain / Wali
            </Link>
            <Link
              to="/verify/kta"
              className="inline-flex h-10 items-center justify-center rounded-lg border px-4 text-sm font-semibold hover:bg-muted"
            >
              Verifikasi KTA
            </Link>
          </div>
        </Panel>
      </div>
    );
  }
  return (
    <div>
      <PageHeader eyebrow="Football Passport" title="Profil pemain belum tertaut" />
      <Panel className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Akun ini belum ditautkan ke profil pemain. Hubungi admin SSB Anda atau ajukan klaim profil
          anak melalui menu Akun.
        </p>
        <Link
          to="/account"
          className="inline-flex h-9 items-center rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground"
        >
          Buka Akun & Pengaturan
        </Link>
      </Panel>
    </div>
  );
}

function RealPlayer({ playerId }: { playerId: string }) {
  const [tab, setTab] = useState<"journey" | "dev">("journey");
  const rec = usePlayerRecord(playerId);
  const eligibilityQ = useQuery({
    queryKey: ["player-competition-status", playerId, rec.data?.player.club_id],
    enabled: !!rec.data,
    queryFn: async () => {
      const playerRecord = rec.data?.player;
      if (!playerRecord) throw new Error("Data pemain tidak tersedia");
      const teamName = playerRecord.clubs?.name ?? playerRecord.team;
      const [matchesResult, finesResult] = await Promise.all([
        supabase
          .from("matches")
          .select("id, kickoff_at, home_team, away_team, tournament_name")
          .or(`home_team.eq.${teamName},away_team.eq.${teamName}`)
          .gte("kickoff_at", new Date().toISOString())
          .order("kickoff_at")
          .limit(1),
        supabase
          .from("invoices")
          .select("id, amount")
          .eq("player_id", playerId)
          .eq("category", "denda_kartu")
          .eq("status", "pending"),
      ]);
      if (matchesResult.error) throw matchesResult.error;
      if (finesResult.error) throw finesResult.error;

      const nextMatch = matchesResult.data?.[0] ?? null;
      let status: PlayerSuspensionStatus | null = null;
      if (nextMatch) {
        const { data, error } = await supabase.rpc("get_player_suspension_status", {
          p_match_id: nextMatch.id,
          p_player_id: playerId,
        });
        if (error) throw error;
        status = data as PlayerSuspensionStatus;
      }

      return {
        nextMatch,
        status,
        pendingFines: (finesResult.data ?? []).map((fine) => ({
          id: fine.id,
          amount: Number(fine.amount),
        })),
      };
    },
  });
  if (rec.isLoading) return <p className="text-sm text-muted-foreground">Memuat passport…</p>;
  if (!rec.data) return <p className="text-sm text-destructive">Data pemain tidak dapat dimuat.</p>;
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[400px_1fr] lg:items-start lg:gap-8">
      <div className="space-y-4 lg:sticky lg:top-10">
        <PassportFromRecord rec={rec.data} />
        <Panel>
          <SectionTitle eyebrow="Kompetisi" title="Kelayakan bertanding" />
          {eligibilityQ.isLoading ? (
            <p className="text-sm text-muted-foreground">Memeriksa status sanksi dan denda…</p>
          ) : eligibilityQ.isError ? (
            <p role="alert" className="text-sm text-destructive">
              Status kelayakan gagal diverifikasi.
            </p>
          ) : eligibilityQ.data ? (
            <div className="space-y-2">
              {eligibilityQ.data.status?.suspended ? (
                <Pill tone="danger">{getSuspensionNotice(eligibilityQ.data.status)?.label}</Pill>
              ) : eligibilityQ.data.pendingFines.length ? (
                <Pill tone="warning">Ada denda kartu tertunda</Pill>
              ) : eligibilityQ.data.status ? (
                <Pill tone="success">Layak bertanding</Pill>
              ) : (
                <Pill tone="neutral">Belum ada laga kompetisi berikutnya</Pill>
              )}
              {eligibilityQ.data.nextMatch && (
                <p className="text-xs text-muted-foreground">
                  {eligibilityQ.data.nextMatch.home_team} vs {eligibilityQ.data.nextMatch.away_team}
                  {" · "}
                  {new Date(eligibilityQ.data.nextMatch.kickoff_at).toLocaleDateString("id-ID")}
                </p>
              )}
              {!!eligibilityQ.data.pendingFines.length && (
                <Link
                  to="/payments"
                  search={{ invoiceId: eligibilityQ.data.pendingFines[0]!.id }}
                  className="inline-flex h-9 items-center justify-center rounded-lg border px-3 text-xs font-semibold hover:bg-muted"
                >
                  Lihat Tagihan Denda
                </Link>
              )}
            </div>
          ) : null}
        </Panel>
        <RecordStats rec={rec.data} />
        <MatchEvaluationPanel rec={rec.data} />
        <CertificatePanel rec={rec.data} />
      </div>
      <div className="space-y-4">
        <Segmented
          options={
            [
              { value: "journey", label: "Journey" },
              { value: "dev", label: "Raport" },
            ] as const
          }
          value={tab}
          onChange={setTab}
        />
        {tab === "journey" ? <JourneyPanel rec={rec.data} /> : <RaportPanel rec={rec.data} />}
      </div>
    </div>
  );
}

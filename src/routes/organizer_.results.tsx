import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Btn, PageHeader, Panel, Pill, SectionTitle } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/organizer_/results")({
  head: () => ({
    meta: [
      { title: "Hasil & Sertifikat · BolaID" },
      { name: "description", content: "Skor, klasemen, dan sertifikat." },
      { property: "og:title", content: "Hasil & Sertifikat · BolaID" },
      { property: "og:description", content: "Skor, klasemen, dan sertifikat." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: POrganizerresults,
});

function POrganizerresults() {
  const qc = useQueryClient();
  const [message, setMessage] = useState("");
  const tournamentsQ = useQuery({
    queryKey: ["organizer-certificate-tournaments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tournaments")
        .select("id, name, slug, status")
        .order("start_date", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const certificatesQ = useQuery({
    queryKey: ["organizer-certificates"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("player_certificates")
        .select("id, certificate_no, award_title, issue_date, player:players(full_name, football_id), tournament:tournaments(name)")
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return data ?? [];
    },
  });
  const issue = useMutation({
    mutationFn: async (tournamentId: string) => {
      const { data, error } = await (supabase as any).rpc("issue_participation_certificates", { p_tournament_id: tournamentId });
      if (error) throw error;
      return data as number;
    },
    onSuccess: (count) => {
      setMessage(`${count} sertifikat diterbitkan`);
      qc.invalidateQueries({ queryKey: ["organizer-certificates"] });
    },
    onError: (error: Error) => setMessage(error.message),
  });

  return (
    <div>
      <PageHeader eyebrow="Panitia Turnamen" title="Hasil & Sertifikat" />
      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Panel>
          <SectionTitle eyebrow="Penerbitan" title="Sertifikat Skuad" />
          <div className="space-y-2">
            {tournamentsQ.data?.map((tournament) => (
              <div key={tournament.id} className="flex items-center gap-3 rounded-xl border p-3">
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{tournament.name}</p><Pill tone={tournament.status === "completed" ? "success" : "neutral"}>{tournament.status}</Pill></div>
                <Btn size="sm" variant="outline" disabled={tournament.status !== "completed" || issue.isPending} onClick={() => issue.mutate(tournament.id)}>Terbitkan Sertifikat</Btn>
              </div>
            ))}
            {!tournamentsQ.data?.length && <p className="text-sm text-muted-foreground">Belum ada turnamen.</p>}
          </div>
          {message && <Pill tone="warning" className="mt-3">{message}</Pill>}
        </Panel>
        <Panel>
          <SectionTitle eyebrow="Verifikasi" title={`${certificatesQ.data?.length ?? 0} Sertifikat Terbaru`} />
          <ul className="divide-y">
            {certificatesQ.data?.map((certificate: any) => (
              <li key={certificate.id} className="py-3 first:pt-0"><p className="text-sm font-semibold">{certificate.player?.full_name}</p><p className="text-xs text-muted-foreground">{certificate.tournament?.name} · {certificate.award_title}</p><Pill className="mt-2 font-mono">{certificate.certificate_no}</Pill></li>
            ))}
            {!certificatesQ.data?.length && <p className="text-sm text-muted-foreground">Belum ada sertifikat diterbitkan.</p>}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

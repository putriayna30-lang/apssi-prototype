import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { Btn, PageHeader, Panel, Pill, SectionTitle } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import { validateLineup, type LineupEntry } from "@/lib/lineup";
import { checkEntityBan, type PlayerSuspensionStatus } from "@/lib/discipline";
import { fetchCoachEligibility } from "@/lib/coach-harmony";
import {
  findSuspendedLineupPlayer,
  getSuspensionNotice,
  suspensionReasonLabel,
} from "@/lib/lineup-suspension";

export const Route = createFileRoute("/coach_/match-lineup")({
  head: () => ({ meta: [{ title: "DSP Pertandingan · BolaID" }] }),
  component: MatchLineupPage,
});

type DraftRow = LineupEntry & { playerName: string; position: "GK" | "DF" | "MF" | "FW" };

function MatchLineupPage() {
  const qc = useQueryClient();
  const [matchId, setMatchId] = useState("");
  const [draft, setDraft] = useState<DraftRow[]>([]);
  const [message, setMessage] = useState("");

  const membershipsQ = useQuery({
    queryKey: ["coach-memberships"],
    queryFn: async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sesi pelatih tidak ditemukan");
      const { data, error } = await supabase
        .from("club_members")
        .select("club_id, role, club:clubs(id, name)")
        .eq("user_id", user.id);
      if (error) throw error;
      return (data ?? []).filter((row) => row.role === "coach" || row.role === "admin");
    },
  });

  const coachSanctionsQ = useQuery({
    queryKey: ["lineup-coach-disciplinary-sanction"],
    enabled: membershipsQ.isSuccess && !!membershipsQ.data?.length,
    queryFn: async () => {
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();
      if (error) throw error;
      if (!user) throw new Error("Sesi pelatih tidak ditemukan");
      return checkEntityBan("coach", user.id);
    },
  });

  const clubNames = useMemo(
    () => membershipsQ.data?.map((row: any) => row.club?.name).filter(Boolean) ?? [],
    [membershipsQ.data],
  );

  const matchesQ = useQuery({
    queryKey: ["lineup-matches", clubNames],
    enabled: clubNames.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("matches")
        .select("id, tournament_name, category, home_team, away_team, kickoff_at, venue")
        .or(`home_team.in.(${clubNames.join(",")}),away_team.in.(${clubNames.join(",")})`)
        .order("kickoff_at");
      if (error) throw error;
      return data ?? [];
    },
  });

  const selectedMatch = matchesQ.data?.find((match) => match.id === matchId) ?? matchesQ.data?.[0];
  const selectedTeam = selectedMatch
    ? clubNames.find((name) => name === selectedMatch.home_team || name === selectedMatch.away_team)
    : undefined;
  const selectedMembership = membershipsQ.data?.find((row: any) => row.club?.name === selectedTeam);
  const eligibilityQ = useQuery({
    queryKey: ["coach-match-eligibility", selectedMembership?.club_id],
    enabled: !!selectedMembership?.club_id,
    queryFn: async () => {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error) throw error;
      if (!user) throw new Error("Sesi pelatih tidak ditemukan");
      return fetchCoachEligibility(user.id, selectedMembership.club_id);
    },
  });

  const squadQ = useQuery({
    queryKey: ["lineup-squad", selectedMatch?.id, selectedTeam],
    enabled: !!selectedMatch && !!selectedTeam,
    queryFn: async () => {
      const membership = membershipsQ.data?.find((row: any) => row.club?.name === selectedTeam);
      const clubId = membership?.club_id;
      if (!clubId || !selectedMatch) return [];
      const { data: tournament, error: tournamentError } = await supabase
        .from("tournaments")
        .select("id")
        .eq("name", selectedMatch.tournament_name)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (tournamentError) throw tournamentError;
      if (!tournament) return [];

      const { data: registration, error: registrationError } = await supabase
        .from("tournament_registrations")
        .select("id")
        .eq("club_id", clubId)
        .eq("tournament_id", tournament.id)
        .eq("status", "approved")
        .limit(1)
        .maybeSingle();
      if (registrationError) throw registrationError;
      if (!registration) return [];

      const { data, error } = await supabase
        .from("tournament_squad")
        .select("registration_id, player:players(id, full_name, position), screening_status")
        .eq("registration_id", registration.id)
        .eq("screening_status", "eligible");
      if (error) throw error;
      return (data ?? []).map((row: any) => ({
        registrationId: row.registration_id,
        ...row.player,
      }));
    },
  });

  const suspensionQ = useQuery({
    queryKey: ["lineup-suspensions", selectedMatch?.id, squadQ.data],
    enabled: !!selectedMatch?.id && !!squadQ.data?.length,
    queryFn: async () => {
      const entries = await Promise.all(
        (squadQ.data ?? []).map(async (player: any) => {
          const { data, error } = await (supabase as any).rpc("get_player_suspension_status", {
            p_match_id: selectedMatch!.id,
            p_player_id: player.id,
          });
          if (error) throw error;
          return [player.id, data as PlayerSuspensionStatus] as const;
        }),
      );
      return new Map(entries);
    },
  });

  const existingQ = useQuery({
    queryKey: ["lineup-existing", selectedMatch?.id],
    enabled: !!selectedMatch,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("match_lineups")
        .select("registration_id, player_id, lineup_type, jersey_number, position, is_captain")
        .eq("match_id", selectedMatch!.id);
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    if (!selectedMatch) return;
    const registrationId = squadQ.data?.[0]?.registrationId;
    const existing = new Map<string, any>(
      (existingQ.data ?? []).map((row: any) => [row.player_id, row]),
    );
    setDraft(
      (squadQ.data ?? []).map((player: any) => {
        const saved = existing.get(player.id);
        return {
          playerId: player.id,
          playerName: player.full_name,
          lineupType: saved?.lineup_type ?? "substitute",
          jerseyNumber: saved?.jersey_number ?? 0,
          position: saved?.position ?? player.position ?? "MF",
          isCaptain: saved?.is_captain ?? false,
        };
      }),
    );
  }, [selectedMatch?.id, squadQ.data, existingQ.data]);

  const save = useMutation({
    mutationFn: async () => {
      if (!selectedMatch || !selectedTeam) throw new Error("Pilih pertandingan dan tim");
      if (eligibilityQ.isLoading || eligibilityQ.isError || !eligibilityQ.data) {
        throw new Error("Status kelayakan kepelatihan belum dapat diverifikasi. Penyimpanan DSP ditahan.");
      }
      if (!eligibilityQ.data.is_eligible) {
        throw new Error(eligibilityQ.data.ineligibility_reasons.join(" "));
      }
      if (coachSanctionsQ.isLoading || coachSanctionsQ.isError) {
        throw new Error(
          "Status sanksi pelatih belum dapat diverifikasi. Penyimpanan lineup ditahan.",
        );
      }
      if (coachSanctionsQ.data?.is_banned) {
        throw new Error(
          `Pelatih diblokir oleh SK ${coachSanctionsQ.data.sk_decision_number ?? "tanpa nomor"}.`,
        );
      }
      if (suspensionQ.isLoading || suspensionQ.isError || !suspensionQ.data) {
        throw new Error(
          "Status suspensi pemain belum dapat diverifikasi. Penyimpanan DSP ditahan.",
        );
      }
      const suspendedPlayer = findSuspendedLineupPlayer(draft, suspensionQ.data);
      if (suspendedPlayer) {
        const status = suspensionQ.data.get(suspendedPlayer.playerId);
        throw new Error(
          `${suspendedPlayer.playerName} sedang tersuspensi karena ${suspensionReasonLabel(status?.reason ?? null)} dan tidak dapat didaftarkan ke DSP.`,
        );
      }
      const active = draft.filter((row) => row.lineupType === "starter" || row.jerseyNumber > 0);
      const result = validateLineup(active);
      if (!result.valid) throw new Error(result.errors.join(". "));
      const registrationId = squadQ.data?.[0]?.registrationId;
      if (!registrationId)
        throw new Error("Tidak ada pendaftaran turnamen yang disetujui untuk klub ini");

      await (supabase as any)
        .from("match_lineups")
        .delete()
        .eq("match_id", selectedMatch.id)
        .eq("registration_id", registrationId);
      if (active.length) {
        const payload = active.map((row) => ({
          match_id: selectedMatch.id,
          registration_id: registrationId,
          player_id: row.playerId,
          lineup_type: row.lineupType,
          jersey_number: row.jerseyNumber,
          position: row.position,
          is_captain: row.isCaptain,
        }));
        const { error } = await (supabase as any).from("match_lineups").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      setMessage("DSP berhasil disimpan");
      qc.invalidateQueries({ queryKey: ["lineup-existing", selectedMatch?.id] });
    },
    onError: (error: Error) => setMessage(error.message),
  });

  function updateRow(playerId: string, patch: Partial<DraftRow>) {
    setDraft((rows) => rows.map((row) => (row.playerId === playerId ? { ...row, ...patch } : row)));
  }

  if (membershipsQ.isLoading) return <p>Memuat akses pelatih…</p>;
  if (!membershipsQ.data?.length)
    return (
      <Panel>
        <div className="flex gap-3">
          <ShieldAlert />
          <p>Akunku bukan anggota klub dengan peran pelatih/admin.</p>
        </div>
      </Panel>
    );

  return (
    <div>
      <PageHeader eyebrow="Coach" title="Daftar Susunan Pemain" />
      {coachSanctionsQ.isLoading && (
        <Panel className="mb-4">
          <p className="text-sm text-muted-foreground">Memeriksa status sanksi pelatih…</p>
        </Panel>
      )}
      {coachSanctionsQ.isError && (
        <Panel className="mb-4 border-danger/40 bg-danger/5">
          <div className="flex gap-3 text-sm text-danger">
            <ShieldAlert className="h-5 w-5 shrink-0" />
            <p>
              Status sanksi tidak dapat diverifikasi. Penyimpanan lineup dinonaktifkan sampai
              pemeriksaan berhasil.
            </p>
          </div>
        </Panel>
      )}
      {(eligibilityQ.isLoading || eligibilityQ.isError || (eligibilityQ.data && !eligibilityQ.data.is_eligible)) && (
        <Panel className="mb-4 border-danger/40 bg-danger/5">
          <div className="flex gap-3 text-sm text-destructive">
            <ShieldAlert className="h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">Pelatih belum memenuhi kelayakan menandatangani atau menyimpan DSP.</p>
              {eligibilityQ.isLoading && <p className="mt-1">Memeriksa KTA APSSI, lisensi PSSI, keanggotaan SSB, dan sanksi Komdis…</p>}
              {eligibilityQ.isError && <p className="mt-1">Data kelayakan kepelatihan gagal dimuat.</p>}
              {eligibilityQ.data?.ineligibility_reasons.map((reason) => <p key={reason} className="mt-1">• {reason}</p>)}
            </div>
          </div>
        </Panel>
      )}
      {coachSanctionsQ.data?.is_banned && (
        <Panel className="mb-4 border-danger/40 bg-danger/5">
          <div className="flex gap-3 text-sm text-danger">
            <ShieldAlert className="h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">
                Akun pelatih sedang terkena sanksi. Lineup tidak dapat disimpan.
              </p>
              <p className="mt-1">
                Nomor SK:{" "}
                <span className="font-mono font-bold">
                  {coachSanctionsQ.data.sk_decision_number ?? "Tidak tersedia"}
                </span>
              </p>
              {coachSanctionsQ.data.end_date && (
                <p className="mt-1">
                  Berlaku sampai{" "}
                  {new Date(`${coachSanctionsQ.data.end_date}T00:00:00`).toLocaleDateString(
                    "id-ID",
                  )}
                </p>
              )}
            </div>
          </div>
        </Panel>
      )}
      <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto">
        {matchesQ.data?.map((match) => (
          <button
            key={match.id}
            onClick={() => setMatchId(match.id)}
            className={`shrink-0 rounded-xl border px-4 py-2 text-left ${match.id === (matchId || selectedMatch?.id) ? "bg-secondary" : "bg-card"}`}
          >
            <b>
              {match.home_team} vs {match.away_team}
            </b>
            <small className="block text-muted-foreground">
              {match.category} · {new Date(match.kickoff_at).toLocaleString("id-ID")}
            </small>
          </button>
        ))}
      </div>
      <Panel>
        <SectionTitle eyebrow={selectedTeam ?? "Tim"} title="Pilih starter dan cadangan" />
        <div className="space-y-2">
          {suspensionQ.isError && (
            <p role="alert" className="text-sm text-destructive">
              Status suspensi pemain gagal dimuat. DSP tidak dapat disimpan sebelum pemeriksaan
              berhasil.
            </p>
          )}
          {draft.map((row) => {
            const suspension = suspensionQ.data?.get(row.playerId);
            const suspended = suspension?.suspended ?? false;
            const notice = getSuspensionNotice(suspension);
            return (
              <div
                key={row.playerId}
                className="grid grid-cols-[1fr_110px_72px_48px] items-center gap-2 border-b py-2 last:border-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{row.playerName}</p>
                  {notice && (
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <Pill tone={notice.tone}>{notice.label}</Pill>
                      {notice.showPaymentLink && (
                        <Link to="/payments" search={{ invoiceId: undefined }} className="text-xs font-semibold underline">
                          Lihat Tagihan
                        </Link>
                      )}
                    </div>
                  )}
                </div>
                <select
                  aria-label={`Jenis line-up ${row.playerName}`}
                  value={row.lineupType}
                  onChange={(event) =>
                    updateRow(row.playerId, {
                      lineupType: event.target.value as "starter" | "substitute",
                    })
                  }
                  disabled={suspended}
                  className="h-9 rounded-lg border bg-background px-2 text-xs"
                >
                  <option value="starter">Starter</option>
                  <option value="substitute">Cadangan</option>
                </select>
                <input
                  aria-label={`Nomor punggung ${row.playerName}`}
                  type="number"
                  min="1"
                  max="99"
                  value={row.jerseyNumber || ""}
                  onChange={(event) =>
                    updateRow(row.playerId, { jerseyNumber: Number(event.target.value) })
                  }
                  disabled={suspended}
                  className="h-9 rounded-lg border bg-background px-2 font-mono"
                />
                <label className="text-xs">
                  <input
                    type="checkbox"
                    checked={row.isCaptain}
                    onChange={(event) =>
                      updateRow(row.playerId, { isCaptain: event.target.checked })
                    }
                    disabled={suspended}
                  />{" "}
                  C
                </label>
              </div>
            );
          })}
          {!draft.length && (
            <p className="text-sm text-muted-foreground">
              Tidak ada pemain eligible untuk pertandingan ini.
            </p>
          )}
        </div>
        {message && <Pill className="mt-3">{message}</Pill>}
        <Btn
          className="mt-4"
          disabled={
            save.isPending ||
            !draft.length ||
            suspensionQ.isLoading ||
            suspensionQ.isError ||
            coachSanctionsQ.isLoading ||
            coachSanctionsQ.isError ||
            coachSanctionsQ.data?.is_banned === true ||
            eligibilityQ.isLoading ||
            eligibilityQ.isError ||
            eligibilityQ.data?.is_eligible === false
          }
          onClick={() => save.mutate()}
        >
          {save.isPending ? "Menyimpan…" : "Simpan DSP"}
        </Btn>
      </Panel>
    </div>
  );
}

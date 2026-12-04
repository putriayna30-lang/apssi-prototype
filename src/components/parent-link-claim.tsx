import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock3, Link2 } from "lucide-react";
import { toast } from "sonner";
import { Btn, Panel, Pill, SectionTitle } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";

export function ParentLinkClaim({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const claimsQ = useQuery({
    queryKey: ["parent-link-claims", userId],
    refetchInterval: (query) =>
      query.state.data?.some((claim) => claim.status === "pending") ? 5_000 : false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_my_parent_link_claims");
      if (error) throw error;
      return data ?? [];
    },
  });
  const requestClaim = useMutation({
    mutationFn: async ({ footballId, birthDate }: { footballId: string; birthDate: string }) => {
      const { data, error } = await supabase.rpc("request_parent_link_claim", {
        p_football_id: footballId.trim(),
        p_birth_date: birthDate,
      });
      if (error) throw error;
      return data as { status: "pending" | "linked"; claim_id?: string };
    },
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["parent-link-claims", userId] });
      if (result.status === "linked") {
        toast.success("Akun wali sudah tertaut ke pemain ini.");
      } else {
        toast.success("Permintaan tautan dikirim", {
          description: "Admin SSB akan memeriksa identitas sebelum akses data anak dibuka.",
        });
      }
    },
    onError: (error: Error) => toast.error(error.message || "Permintaan tautan gagal dikirim."),
  });

  useEffect(() => {
    if (!claimsQ.data?.some((claim) => claim.status === "approved")) return;
    void queryClient.invalidateQueries({ queryKey: ["player-links", userId, "parent"] });
    toast.success("Anak tertaut. Rapor, latihan, dan persetujuan scouting kini tersedia.");
  }, [claimsQ.data, queryClient, userId]);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    requestClaim.mutate({
      footballId: String(formData.get("footballId") ?? ""),
      birthDate: String(formData.get("birthDate") ?? ""),
    });
    event.currentTarget.reset();
  }

  return (
    <Panel>
      <SectionTitle eyebrow="Verifikasi akun wali" title="Tautkan anak" />
      <p className="mb-4 text-sm text-muted-foreground">
        Masukkan Football ID dan tanggal lahir. Tanggal lahir hanya digunakan untuk mencocokkan
        tahun registrasi dan tidak disimpan. Akses rapor, latihan, serta persetujuan scouting
        terbuka setelah admin SSB menyetujui permintaan.
      </p>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="grid gap-1 text-sm font-semibold">
          Football ID
          <input
            name="footballId"
            required
            autoComplete="off"
            maxLength={40}
            placeholder="IDN-FB-2012-000001"
            className="h-10 rounded-lg border bg-background px-3 font-mono text-sm"
          />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          Tanggal lahir
          <input
            name="birthDate"
            type="date"
            required
            max={new Date().toISOString().slice(0, 10)}
            className="h-10 rounded-lg border bg-background px-3 text-sm"
          />
        </label>
        <Btn type="submit" disabled={requestClaim.isPending}>
          <Link2 className="h-4 w-4" />
          {requestClaim.isPending ? "Mengirim…" : "Kirim permintaan"}
        </Btn>
      </form>
      {claimsQ.isError && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Status permintaan gagal dimuat.
        </p>
      )}
      {claimsQ.data && claimsQ.data.length > 0 && (
        <ul className="mt-4 divide-y">
          {claimsQ.data.map((claim) => (
            <li
              key={claim.claim_id}
              className="flex flex-wrap items-center gap-2 py-3 first:pt-0 last:pb-0"
            >
              {claim.status === "approved" ? (
                <CheckCircle2 className="h-4 w-4 text-success" />
              ) : claim.status === "pending" ? (
                <Clock3 className="h-4 w-4 text-warning" />
              ) : (
                <Pill tone="danger">Ditolak</Pill>
              )}
              <span className="text-sm font-semibold">
                {claim.status === "approved"
                  ? "Tautan disetujui"
                  : claim.status === "pending"
                    ? "Menunggu pemeriksaan admin SSB"
                    : "Permintaan tautan ditolak"}
              </span>
              {claim.review_note && (
                <span className="text-xs text-muted-foreground">{claim.review_note}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

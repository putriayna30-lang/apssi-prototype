import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { fetchApssiChapters, fetchCoachApssiProfiles } from "@/lib/apssi";
import { sampleApssiKta, toApssiKta } from "@/lib/apssi-kta";
import { ApssiKtaCard } from "@/components/apssi-kta-card";
import { Btn, Pill } from "@/components/kit";

export function CoachApssiKta() {
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) =>
      setUserId(session?.user.id ?? null),
    );
    return () => data.subscription.unsubscribe();
  }, []);
  const query = useQuery({
    queryKey: ["coach-own-apssi-kta", userId],
    enabled: typeof userId === "string",
    queryFn: async () => {
      const [profiles, chapters] = await Promise.all([
        fetchCoachApssiProfiles(),
        fetchApssiChapters(),
      ]);
      const own = profiles.find((profile) => profile.coach_user_id === userId);
      return own
        ? toApssiKta(
            own,
            chapters.find((chapter) => chapter.id === own.chapter_id)?.name ??
              "Wilayah belum tercatat",
          )
        : null;
    },
  });
  const details = userId === null ? sampleApssiKta : query.data;
  return (
    <section className="my-6 border-y py-5" aria-label="KTA Digital APSSI">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-muted-foreground">KEANGGOTAAN PELATIH</p>
          <h2 className="mt-1 text-xl font-bold">KTA Digital APSSI</h2>
        </div>
        {userId === null && <Pill tone="warning">Contoh desain</Pill>}
      </div>
      {userId === undefined || (typeof userId === "string" && query.isPending) ? (
        <p className="py-8 text-sm text-muted-foreground">Memuat kartu anggota…</p>
      ) : query.isError ? (
        <div className="py-5">
          <p className="mb-3 text-sm text-destructive">KTA belum dapat dimuat.</p>
          <Btn variant="outline" size="sm" onClick={() => void query.refetch()}>
            Coba lagi
          </Btn>
        </div>
      ) : details ? (
        <ApssiKtaCard details={details} />
      ) : (
        <p className="py-5 text-sm text-muted-foreground">
          Keanggotaan APSSI belum terhubung ke akun Anda. Nomor KTA belum diterbitkan.
        </p>
      )}
      {userId === null && (
        <Link
          to="/auth"
          search={{ redirect: "/coach" }}
          className="mt-3 inline-block text-sm font-semibold text-primary underline underline-offset-4"
        >
          Masuk untuk melihat KTA Anda
        </Link>
      )}
    </section>
  );
}

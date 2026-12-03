import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AlertTriangle, BadgeCheck, CalendarDays, ShieldAlert } from "lucide-react";
import logo from "@/assets/apssi-logo.png.asset.json";
import { verifyCoachKtaByToken } from "@/lib/apssi";

export const Route = createFileRoute("/verify_/kta")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Verifikasi KTA Digital APSSI · BolaID" },
      {
        name: "description",
        content: "Validasi keanggotaan dan status disiplin KTA Digital Pelatih APSSI Sulawesi Selatan.",
      },
      { property: "og:title", content: "Verifikasi KTA Digital APSSI" },
      {
        property: "og:description",
        content: "Periksa keabsahan KTA pelatih dan status Komdis secara resmi.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VerifyKtaPage,
});

function VerifyKtaPage() {
  const [token, setToken] = useState("");

  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get("token") ?? "");
  }, []);

  const verification = useQuery({
    queryKey: ["verify-coach-kta", token],
    enabled: token.length > 0,
    queryFn: () => verifyCoachKtaByToken(token),
  });

  const result = verification.data;

  return (
    <main className="mx-auto min-h-[100dvh] w-full max-w-lg px-4 py-8">
      <header className="mb-5 flex items-center gap-3 border-b border-border pb-4">
        <img src={logo.url} alt="Logo APSSI" className="h-12 w-12 object-contain" />
        <div>
          <p className="text-xs font-semibold text-primary">APSSI SULAWESI SELATAN</p>
          <h1 className="mt-1 text-xl font-bold">Verifikasi KTA Digital</h1>
        </div>
      </header>

      {!token ? (
        <div className="rounded-md border border-warning/40 bg-warning/5 p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 text-warning" />
            <div>
              <h2 className="font-bold">Token verifikasi tidak tersedia</h2>
              <p className="mt-1 text-sm text-muted-foreground">Pindai QR pada sisi belakang KTA untuk memulai pemeriksaan.</p>
            </div>
          </div>
        </div>
      ) : verification.isPending ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Memeriksa keabsahan KTA…</p>
      ) : verification.isError ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-5">
          <h2 className="font-bold text-destructive">Pemeriksaan tidak dapat dijalankan</h2>
          <p className="mt-1 text-sm text-muted-foreground">Silakan coba lagi atau pindai ulang kode QR.</p>
        </div>
      ) : result && !result.valid && !result.full_name ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-5">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 text-destructive" />
            <div>
              <h2 className="font-bold text-destructive">DATA KTA TIDAK DITEMUKAN ATAU TIDAK VALID</h2>
              <p className="mt-1 text-sm text-muted-foreground">{result.message ?? "KTA tidak ditemukan atau belum terdaftar resmi"}</p>
            </div>
          </div>
        </div>
      ) : result ? (
        <article className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="border-b border-border p-5">
            <div className="flex items-center gap-2">
              {result.is_expired ? (
                <AlertTriangle className="h-5 w-5 text-warning" />
              ) : (
                <BadgeCheck className="h-5 w-5 text-success" />
              )}
              <h2 className={`font-bold ${result.is_expired ? "text-warning" : "text-success"}`}>
                {result.is_expired ? "KTA TELAH KADALUWARSA" : "TERVERIFIKASI RESMI APSSI"}
              </h2>
            </div>
          </div>

          {result.is_sanctioned && result.sanction_info && (
            <div className="border-b border-destructive/30 bg-destructive p-4 text-destructive-foreground">
              <div className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 h-5 w-5" />
                <div>
                  <h3 className="font-bold">PELATIH DALAM MASA SANKSI / SKORSING KOMDIS</h3>
                  <p className="mt-1 text-sm">
                    {String(result.sanction_info.violation_category).replaceAll("_", " ")} · SK {result.sanction_info.sk_decision_number}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="p-5">
            <p className="text-xs font-semibold text-muted-foreground">NAMA LENGKAP</p>
            <h3 className="mt-1 text-xl font-bold">{result.full_name}</h3>
            <p className="mt-2 font-mono text-sm font-bold text-primary">{result.kta_number}</p>

            <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-md border border-border p-3">
                <dt className="text-xs text-muted-foreground">Wilayah APSSI</dt>
                <dd className="mt-1 font-semibold">{result.chapter_name}</dd>
              </div>
              <div className="rounded-md border border-border p-3">
                <dt className="text-xs text-muted-foreground">Tingkat Lisensi</dt>
                <dd className="mt-1 font-semibold">{result.license_level?.replaceAll("_", " ") ?? "Belum tercatat"}</dd>
              </div>
              <div className="rounded-md border border-border p-3">
                <dt className="text-xs text-muted-foreground">Tanggal Penerbitan</dt>
                <dd className="mt-1 flex items-center gap-2 font-semibold"><CalendarDays className="h-4 w-4" />{result.issued_at ? new Date(result.issued_at).toLocaleDateString("id-ID") : "-"}</dd>
              </div>
              <div className="rounded-md border border-border p-3">
                <dt className="text-xs text-muted-foreground">Batas Berlaku</dt>
                <dd className="mt-1 font-semibold">{result.valid_until ? new Date(result.valid_until).toLocaleDateString("id-ID") : "-"}</dd>
              </div>
            </dl>
          </div>
        </article>
      ) : null}
    </main>
  );
}

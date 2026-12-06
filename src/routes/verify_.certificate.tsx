import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, BadgeCheck, CalendarDays, ShieldAlert } from "lucide-react";
import logo from "@/assets/logo-apssi.png";
import { verifyApssiCertificateByToken } from "@/lib/apssi-events";

export const Route = createFileRoute("/verify_/certificate")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>) => ({ token: typeof search["token"] === "string" ? search["token"] : "" }),
  head: () => ({
    meta: [{ title: "Verifikasi Sertifikat APSSI · BolaID" }, { name: "description", content: "Validasi resmi sertifikat pelatih dan acara APSSI." }],
  }),
  component: VerifyCertificatePage,
});

function VerifyCertificatePage() {
  const { token: searchToken } = Route.useSearch();
  const [token, setToken] = useState(searchToken);

  useEffect(() => {
    if (!searchToken) setToken(new URLSearchParams(window.location.search).get("token") ?? "");
  }, [searchToken]);

  const verification = useQuery({
    queryKey: ["verify-apssi-certificate", token],
    enabled: !!token,
    queryFn: () => verifyApssiCertificateByToken(token),
  });

  const result = verification.data;

  return (
    <main className="mx-auto min-h-[100dvh] w-full max-w-lg px-4 py-8">
      <header className="mb-5 flex items-center gap-3 border-b pb-4">
        <img src={logo} alt="Logo APSSI" className="h-12 w-12 object-contain" />
        <div>
          <p className="text-xs font-semibold text-primary">APSSI SULAWESI SELATAN</p>
          <h1 className="mt-1 text-xl font-bold">Verifikasi Sertifikat Digital</h1>
        </div>
      </header>

      {!token ? (
        <div className="rounded-md border border-warning/40 bg-warning/5 p-5">
          <div className="flex items-start gap-3"><AlertTriangle className="mt-0.5 h-5 w-5 text-warning" /><div><h2 className="font-bold">Token sertifikat tidak tersedia</h2><p className="mt-1 text-sm text-muted-foreground">Pindai QR pada sertifikat untuk memulai pemeriksaan.</p></div></div>
        </div>
      ) : verification.isPending ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Memeriksa keabsahan sertifikat…</p>
      ) : verification.isError || !result ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-5">
          <div className="flex items-start gap-3"><ShieldAlert className="mt-0.5 h-5 w-5 text-destructive" /><div><h2 className="font-bold text-destructive">SERTIFIKAT TIDAK DITEMUKAN ATAU TOKEN PALSU</h2><p className="mt-1 text-sm text-muted-foreground">Token rusak atau sertifikat belum diterbitkan secara resmi.</p></div></div>
        </div>
      ) : (
        <article className="overflow-hidden rounded-lg border bg-card">
          <div className="border-b p-5">
            <div className="flex items-center gap-2">
              {result.status === "active" ? <BadgeCheck className="h-5 w-5 text-success" /> : <AlertTriangle className="h-5 w-5 text-warning" />}
              <h2 className={`font-bold ${result.status === "active" ? "text-success" : "text-warning"}`}>
                {result.status === "active" ? "TERVERIFIKASI RESMI APSSI SULAWESI SELATAN" : "SERTIFIKAT DICABUT"}
              </h2>
            </div>
          </div>
          <div className="p-5">
            <p className="text-xs font-semibold text-muted-foreground">NOMOR SERTIFIKAT</p>
            <p className="mt-1 font-mono text-sm font-bold text-primary">{result.certificate_no}</p>
            <h3 className="mt-5 text-xl font-bold">{result.recipient_name}</h3>
            <p className="mt-1 text-sm font-semibold">{result.title}</p>
            <dl className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-md border p-3"><dt className="text-xs text-muted-foreground">Poin CPD</dt><dd className="mt-1 font-semibold">{result.cpd_points} poin</dd></div>
              <div className="rounded-md border p-3"><dt className="text-xs text-muted-foreground">Tanggal penerbitan</dt><dd className="mt-1 flex items-center gap-2 font-semibold"><CalendarDays className="h-4 w-4" />{new Date(result.issue_date).toLocaleDateString("id-ID")}</dd></div>
              {result.chapter_name && <div className="rounded-md border p-3 sm:col-span-2"><dt className="text-xs text-muted-foreground">Penyelenggara</dt><dd className="mt-1 font-semibold">{result.chapter_name}</dd></div>}
            </dl>
          </div>
        </article>
      )}
    </main>
  );
}

import { useRef, useState } from "react";
import { ArrowLeftRight, Download, FileDown, LoaderCircle, Shield, UserRound } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { Btn } from "@/components/kit";
import logo from "@/assets/apssi-logo.png.asset.json";
import type { ApssiKtaDetails } from "@/lib/apssi-kta";
import { generateKtaVerificationUrl } from "@/lib/apssi-kta";

function KtaFace({ details, back = false }: { details: ApssiKtaDetails; back?: boolean }) {
  const status = details.sample
    ? "CONTOH DESAIN"
    : ({
        registered: "TERDAFTAR",
        draft: "BELUM DIAJUKAN",
        pending: "MENUNGGU VERIFIKASI",
        rejected: "DITOLAK",
        suspended: "SKORSING",
        banned: "BANNED",
      }[details.status] ?? "BELUM TERVERIFIKASI");
  const initials = details.name
    .split(/\s+/)
    .map((word) => word[0] ?? "")
    .slice(0, 2)
    .join("");
  return (
    <article
      className={`apssi-kta ${back ? "apssi-kta-back" : ""}`}
      aria-label={back ? "Sisi belakang KTA APSSI" : "Sisi depan KTA APSSI"}
    >
      <img src={logo.url} alt="" className="kta-watermark" aria-hidden="true" />
      <header className="kta-header">
        <img src={logo.url} alt="Logo resmi APSSI" className="kta-logo" crossOrigin="anonymous" />
        <div className="kta-brand">
          <strong>APSSI</strong>
          <span>
            ASOSIASI PELATIH SEPAKBOLA
            <br />
            SELURUH INDONESIA
          </span>
        </div>
        <span className="kta-region">
          SULAWESI
          <br />
          SELATAN
        </span>
      </header>
      <div className="kta-rule" />
      {back ? (
        <div className="kta-back-content">
          <div className="kta-verification">
            {details.sample ? (
              <QRCodeSVG
                value="APSSI:KTA:DEMO"
                size={88}
                bgColor="var(--kta-paper)"
                fgColor="var(--kta-ink)"
              />
            ) : details.verificationToken ? (
              <QRCodeSVG
                value={generateKtaVerificationUrl(details.verificationToken)}
                size={88}
                bgColor="var(--kta-paper)"
                fgColor="var(--kta-ink)"
              />
            ) : (
              <Shield aria-hidden="true" />
            )}
            <span>{details.sample ? "QR CONTOH" : details.verificationToken ? "QR VERIFIKASI RESMI" : "QR BELUM TERBIT"}</span>
          </div>
          <div className="kta-back-text">
            <h3>KARTU TANDA ANGGOTA</h3>
            <p>{details.chapter}</p>
            <dl>
              <dt>Nomor keanggotaan</dt>
              <dd>{details.number ?? "Belum diterbitkan"}</dd>
              <dt>Masa berlaku KTA</dt>
              <dd>{details.validUntil ? new Date(details.validUntil).toLocaleDateString("id-ID") : "Belum ditetapkan"}</dd>
            </dl>
            <p className="kta-disclaimer">
              {details.sample
                ? "Contoh desain — bukan bukti keanggotaan dan bukan QR verifikasi."
                : details.verificationToken
                  ? "Pindai untuk memeriksa keabsahan keanggotaan dan status disiplin di pangkalan data resmi APSSI."
                  : "Status mengikuti catatan keanggotaan APSSI. QR verifikasi belum diterbitkan."}
            </p>
          </div>
        </div>
      ) : (
        <div className="kta-front-content">
          <div className="kta-portrait">
            <UserRound aria-hidden="true" />
            <span>{initials}</span>
          </div>
          <div className="kta-identity">
            <p className="kta-overline">KARTU TANDA ANGGOTA · PELATIH</p>
            <h3>{details.name}</h3>
            <p className="kta-number">{details.number ?? "NOMOR KTA BELUM TERBIT"}</p>
            <div className="kta-fields">
              <div>
                <span>WILAYAH</span>
                <strong>{details.chapter}</strong>
              </div>
              <div>
                <span>LISENSI</span>
                <strong>{details.license ?? "Belum tercatat"}</strong>
              </div>
            </div>
          </div>
        </div>
      )}
      <footer className="kta-footer">
        <span className="kta-status">
          <Shield aria-hidden="true" />
          {status}
        </span>
        <span>{back ? "KEANGGOTAAN APSSI" : "KTA DIGITAL"}</span>
      </footer>
    </article>
  );
}

export function ApssiKtaCard({ details }: { details: ApssiKtaDetails }) {
  const [back, setBack] = useState(false);
  const [exporting, setExporting] = useState<"png" | "pdf" | null>(null);
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const download = async (format: "png" | "pdf") => {
    if (!frontRef.current || !backRef.current || exporting) return;
    setExporting(format);
    try {
      await document.fonts.ready;
      const { toPng } = await import("html-to-image");
      const options = { pixelRatio: 2, cacheBust: false, skipFonts: true };
      const filename = `APSSI-KTA-${details.sample ? "contoh" : (details.number ?? "pratinjau").replace(/[^\w-]/g, "-")}`;
      if (format === "png") {
        const image = await toPng(back ? backRef.current : frontRef.current, options);
        const link = document.createElement("a");
        link.href = image;
        link.download = `${filename}-${back ? "belakang" : "depan"}.png`;
        link.click();
      } else {
        const { jsPDF } = await import("jspdf");
        const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: [85.6, 53.98] });
        const frontImage = await toPng(frontRef.current, options);
        const backImage = await toPng(backRef.current, options);
        pdf.addImage(frontImage, "PNG", 0, 0, 85.6, 53.98);
        pdf.addPage([85.6, 53.98], "landscape");
        pdf.addImage(backImage, "PNG", 0, 0, 85.6, 53.98);
        pdf.save(`${filename}.pdf`);
      }
    } catch {
      toast.error("Kartu belum berhasil diunduh. Silakan coba lagi.");
    } finally {
      setExporting(null);
    }
  };
  return (
    <div className="kta-viewer">
      <div className="kta-visible-face" key={back ? "back" : "front"}>
        <KtaFace details={details} back={back} />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <Btn
          variant="outline"
          size="sm"
          className="rounded-md"
          onClick={() => setBack(!back)}
          aria-label="Balik KTA"
          aria-pressed={back}
          title="Balik kartu"
        >
          <ArrowLeftRight className="h-4 w-4" />
          {back ? "Sisi depan" : "Sisi belakang"}
        </Btn>
        <div className="flex gap-2">
          <Btn
            variant="outline"
            size="sm"
            className="rounded-md"
            disabled={!!exporting}
            onClick={() => void download("png")}
            title="Unduh sisi yang tampil sebagai PNG"
          >
            {exporting === "png" ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            PNG
          </Btn>
          <Btn
            variant="outline"
            size="sm"
            className="rounded-md"
            disabled={!!exporting}
            onClick={() => void download("pdf")}
            title="Unduh kedua sisi sebagai PDF"
          >
            {exporting === "pdf" ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <FileDown className="h-4 w-4" />
            )}
            PDF
          </Btn>
        </div>
      </div>
      <div className="kta-export" aria-hidden="true">
        <div ref={frontRef}>
          <KtaFace details={details} />
        </div>
        <div ref={backRef}>
          <KtaFace details={details} back />
        </div>
      </div>
    </div>
  );
}

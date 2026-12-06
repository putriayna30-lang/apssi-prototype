import { BadgeCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { QRCodeSVG } from "qrcode.react";
import { passportQrPayload } from "@/lib/passport";

function PassportQr({ token }: { token: string }) {
  return (
    <div className="rounded-lg bg-chalk p-1.5" role="img" aria-label="QR Football Passport untuk check-in">
      <QRCodeSVG
        value={passportQrPayload(token)}
        size={76}
        level="M"
        bgColor="transparent"
        fgColor="currentColor"
        className="text-pitch-deep"
      />
    </div>
  );
}

export type PassportData = {
  name: string;
  organization: string;
  initials: string;
  footballId: string;
  passportToken: string;
  verified: boolean;
  legalStatus: string;
  birthYear: number | string;
  position: string;
  foot: string;
  category: string;
};

export function FootballIdCard({ className, data }: { className?: string; data?: PassportData }) {
  if (!data) {
    return (
      <div className={cn("rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground", className)}>
        Data kartu paspor belum tersedia.
      </div>
    );
  }
  const player = data;
  const fields = [
    ["Tahun lahir", String(player.birthYear)],
    ["Posisi", player.position],
    ["Kaki", player.foot],
    ["Kategori", player.category],
  ];
  return (
    <article
      className={cn(
        "pitch-stripes relative overflow-hidden rounded-3xl p-5 text-pitch-foreground shadow-passport sm:p-6",
        className,
      )}
    >
      <div className="chalk-lines pointer-events-none absolute inset-0" aria-hidden />
      <div className="relative flex items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-pitch-muted">
            Football Passport · Indonesia
          </p>
          <h2 className="mt-2 text-[26px] font-extrabold leading-none sm:text-3xl">
            {player.name}
          </h2>
          <p className="mt-1.5 text-sm text-pitch-foreground/75">{player.organization}</p>
        </div>
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-signal font-display text-xl font-extrabold text-signal-foreground">
          {player.initials}
        </span>
      </div>

      <div className="relative mt-6 flex items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-pitch-muted">
            Football ID
          </p>
          <p className="mt-1 font-mono text-base font-bold tracking-wider sm:text-lg">
            {player.footballId}
          </p>
          {player.verified && player.legalStatus === "verified" && (
            <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-pitch-foreground/10 px-2 py-0.5 text-[11px] font-semibold">
              <BadgeCheck className="h-3.5 w-3.5 text-signal" /> SSB Terverifikasi Asosiasi
            </p>
          )}
        </div>
        <PassportQr token={player.passportToken} />
      </div>

      <dl className="relative mt-5 grid grid-cols-4 gap-2 border-t border-pitch-foreground/15 pt-4">
        {fields.map(([k, v]) => (
          <div key={k}>
            <dt className="text-[10px] uppercase tracking-wider text-pitch-muted">{k}</dt>
            <dd className="mt-0.5 font-display text-sm font-bold">{v}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

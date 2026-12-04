import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Building2,
  CalendarDays,
  ClipboardCheck,
  Flag,
  IdCard,
  Search,
  ShieldCheck,
  Trophy,
  Users,
} from "lucide-react";
import apssiLogo from "@/assets/logo-apssi.png";
import pssiLogo from "@/assets/logo-pssi.png";
import { buttonVariants } from "@/components/kit";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "APSSI BolaID — Platform Digital Pembinaan & Ekosistem Sepak Bola Usia Dini" },
      {
        name: "description",
        content: "Sinergi resmi PSSI & APSSI dalam standardisasi kepelatihan, legalitas SSB, lisensi wasit, kompetisi, dan Football Passport anak.",
      },
      { property: "og:title", content: "APSSI BolaID — Platform Digital Pembinaan & Ekosistem Sepak Bola Usia Dini" },
      {
        property: "og:description",
        content: "Sinergi resmi PSSI & APSSI dalam standardisasi kepelatihan, legalitas SSB, lisensi wasit, kompetisi, dan Football Passport anak.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const ecosystem = [
  {
    icon: ClipboardCheck,
    eyebrow: "PENGEMBANGAN SDM",
    title: "Pelatih & Kurikulum Filanesia",
    description: "KTA digital APSSI, modul penilaian 18 aspek, dan akses bursa kerja SSB.",
    to: "/coach" as const,
  },
  {
    icon: Building2,
    eyebrow: "MANAJEMEN KLUB",
    title: "SSB & Akademi",
    description: "Legalitas klub, manajemen roster, absensi latihan QR, dan transparansi iuran.",
    to: "/ssb" as const,
  },
  {
    icon: IdCard,
    eyebrow: "PERLINDUNGAN PEMAIN",
    title: "Pemain & Wali Murid",
    description: "Football Passport, riwayat perkembangan, dan persetujuan izin scouting oleh wali.",
    to: "/parent" as const,
  },
  {
    icon: Flag,
    eyebrow: "INTEGRITAS KOMPETISI",
    title: "Wasit & Penyelenggara",
    description: "Lisensi PSSI, digital match sheet, jadwal pertandingan, dan drawing resmi.",
    to: "/organizer" as const,
  },
];

const statistics = [
  ["25", "Asosiasi Kab/Kota Sulsel"],
  ["1.200+", "Pelatih terlisensi"],
  ["80+", "SSB terverifikasi"],
  ["3.500+", "Pemain aktif"],
];

function Index() {
  return (
    <div>
      <section className="pitch-stripes relative isolate overflow-hidden bg-pitch-deep text-pitch-foreground">
        <div className="mx-auto grid min-h-[590px] max-w-7xl items-end gap-12 px-4 pb-14 pt-16 sm:px-6 sm:pb-16 lg:min-h-[650px] lg:grid-cols-[1.2fr_0.8fr] lg:items-center lg:px-8 lg:py-20">
          <div className="max-w-3xl">
            <p className="inline-flex items-center gap-2 border border-pitch-foreground/30 bg-pitch-deep/50 px-3 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-pitch-foreground sm:text-xs">
              <BadgeCheck className="h-4 w-4 text-signal" />
              Kemitraan Resmi PSSI & APSSI Sulsel · Pilot Project Sulawesi Selatan
            </p>
            <h1 className="mt-6 max-w-3xl font-display text-4xl font-extrabold leading-[1.04] sm:text-5xl lg:text-6xl">
              Satu Platform Resmi. Standar Nasional Sepak Bola Usia Dini.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-pitch-foreground/85 sm:text-lg">
              Sinergi pembinaan sepak bola dari lapangan ke ekosistem digital: standardisasi Filanesia, KTA Pelatih digital, verifikasi SSB, dan Football Passport anak yang menjaga riwayat perkembangan.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link to="/verify/kta" className={cn(buttonVariants({ variant: "signal", size: "lg" }))}>
                Cek Validasi KTA Pelatih <ArrowRight className="h-4 w-4" />
              </Link>
              <a href="#ekosistem" className={cn(buttonVariants({ variant: "chalkOutline", size: "lg" }))}>
                Jelajahi Ekosistem
              </a>
            </div>
            <div className="mt-10 flex items-center gap-4 border-t border-pitch-foreground/20 pt-5">
              <img src={pssiLogo} alt="PSSI" className="h-9 w-[68px] rounded-sm bg-white object-contain" />
              <span className="h-8 w-px bg-pitch-foreground/30" />
              <img src={apssiLogo} alt="APSSI" className="h-11 w-11 object-contain" />
              <p className="max-w-xs text-xs leading-relaxed text-pitch-foreground/75">Kolaborasi organisasi sepak bola nasional dan asosiasi pelatih Indonesia.</p>
            </div>
          </div>
          <aside className="hidden justify-self-end border-l border-pitch-foreground/30 pl-7 lg:block">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-signal">Sulawesi Selatan</p>
            <p className="mt-3 max-w-xs font-display text-2xl font-bold leading-snug">Dari pembinaan yang terukur, lahir sepak bola yang lebih kuat.</p>
            <a href="#ekosistem" className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-pitch-foreground hover:text-signal">Kenali ekosistem <ArrowRight className="h-4 w-4" /></a>
          </aside>
        </div>
      </section>

      <section aria-label="Ringkasan cakupan program" className="border-b bg-chalk">
        <div className="mx-auto grid max-w-7xl grid-cols-2 divide-x divide-y sm:grid-cols-4 sm:divide-y-0 px-4 sm:px-6 lg:px-8">
          {statistics.map(([value, label]) => (
            <div key={label} className="px-4 py-5 sm:px-6 sm:py-7">
              <p className="font-display text-2xl font-extrabold text-primary sm:text-3xl">{value}</p>
              <p className="mt-1 text-xs font-semibold leading-snug text-muted-foreground sm:text-sm">{label}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="ekosistem" className="scroll-mt-24 bg-background">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="mb-9 flex flex-col justify-between gap-4 border-b pb-6 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Ekosistem pembinaan terintegrasi</p>
              <h2 className="mt-2 max-w-2xl font-display text-3xl font-extrabold leading-tight sm:text-4xl">Satu standar, terhubung di setiap peran.</h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-muted-foreground">Perangkat kerja untuk organisasi, pelatih, klub, keluarga, dan penyelenggara kompetisi usia dini.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {ecosystem.map(({ icon: Icon, eyebrow, title, description, to }) => (
              <Link key={to} to={to} className="group flex min-h-[250px] flex-col border bg-card p-5 transition-colors hover:border-primary/50 hover:bg-secondary/40 sm:p-6">
                <span className="flex h-11 w-11 items-center justify-center bg-secondary text-primary transition-colors group-hover:bg-signal group-hover:text-signal-foreground"><Icon className="h-5 w-5" /></span>
                <p className="mt-6 font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{eyebrow}</p>
                <h3 className="mt-2 font-display text-lg font-bold leading-tight">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
                <span className="mt-auto flex items-center gap-2 pt-5 text-xs font-bold text-primary">Buka portal <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" /></span>
              </Link>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t pt-4 text-xs font-semibold text-muted-foreground">
            <span className="inline-flex items-center gap-2"><Users className="h-4 w-4 text-primary" />Akses berbasis peran</span>
            <span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-primary" />Persetujuan wali untuk data pemain anak</span>
            <Link to="/referee" className="inline-flex items-center gap-2 hover:text-primary"><Flag className="h-4 w-4" />Portal wasit</Link>
            <Link to="/player" className="inline-flex items-center gap-2 hover:text-primary"><IdCard className="h-4 w-4" />Football Passport</Link>
          </div>
        </div>
      </section>

      <section id="pelatih-kta" className="scroll-mt-24 border-y bg-secondary/45">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:items-center lg:px-8 lg:py-18">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Standar kepelatihan</p>
            <h2 className="mt-3 font-display text-3xl font-extrabold leading-tight">Pelatih berkualitas. Pembinaan lebih terarah.</h2>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">KTA digital, prinsip Filanesia, dan penilaian perkembangan pemain tersusun dalam satu alur pembinaan yang dapat ditinjau.</p>
            <Link to="/coach" className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-primary hover:underline">Portal pelatih <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div className="grid gap-px border bg-border sm:grid-cols-3">
            {[
              [BookOpen, "Filanesia", "Acuan kurikulum pembinaan"],
              [ClipboardCheck, "18 aspek", "Modul penilaian pemain"],
              [BadgeCheck, "KTA digital", "Validasi keanggotaan APSSI"],
            ].map(([Icon, title, description]) => {
              const FeatureIcon = Icon as typeof BookOpen;
              return <div key={String(title)} className="bg-card p-5 sm:p-6"><FeatureIcon className="h-5 w-5 text-primary" /><h3 className="mt-5 font-display text-lg font-bold">{String(title)}</h3><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{String(description)}</p></div>;
            })}
          </div>
        </div>
      </section>

      <section id="verifikasi" className="scroll-mt-24 bg-background">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1fr] lg:items-center lg:px-8 lg:py-20">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Pemeriksaan publik</p>
            <h2 className="mt-3 max-w-xl font-display text-3xl font-extrabold leading-tight sm:text-4xl">Pastikan identitas terdaftar sebelum melangkah.</h2>
            <p className="mt-4 max-w-lg text-sm leading-relaxed text-muted-foreground">Verifikasi KTA Pelatih melalui token pada QR resmi. Pemain dan wali dapat membuka Football Passport setelah masuk ke akun tertaut.</p>
          </div>
          <div className="border bg-card p-5 shadow-card sm:p-7">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center bg-signal text-signal-foreground"><Search className="h-5 w-5" /></span>
              <div><h3 className="font-display text-lg font-bold">Verifikasi KTA Pelatih</h3><p className="text-xs text-muted-foreground">Gunakan token yang tercantum pada QR KTA.</p></div>
            </div>
            <form action="/verify/kta" method="get" className="mt-5 flex flex-col gap-2 sm:flex-row">
              <label className="sr-only" htmlFor="kta-token">Token verifikasi KTA</label>
              <input id="kta-token" name="token" required autoComplete="off" placeholder="Masukkan token verifikasi" className="h-11 min-w-0 flex-1 border bg-background px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20" />
              <button type="submit" className={cn(buttonVariants({ variant: "signal" }))}>Periksa KTA <ArrowRight className="h-4 w-4" /></button>
            </form>
            <div className="mt-5 flex items-start gap-3 border-t pt-4">
              <IdCard className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <p className="text-xs leading-relaxed text-muted-foreground">Mencari Football Passport? <Link to="/auth" search={{ redirect: "/player" }} className="font-bold text-primary underline underline-offset-2">Masuk untuk membuka passport tertaut</Link>.</p>
            </div>
          </div>
        </div>
      </section>

      <section id="turnamen" className="scroll-mt-24 bg-pitch-deep text-pitch-foreground">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-12 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
          <div className="flex items-start gap-4">
            <Trophy className="mt-1 h-6 w-6 shrink-0 text-signal" />
            <div><p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-pitch-muted">Kompetisi transparan</p><h2 className="mt-1 font-display text-2xl font-bold">Jadwal dan pertandingan dalam satu kalender.</h2><p className="mt-2 text-sm text-pitch-foreground/70">Ikuti agenda latihan, pertandingan, dan penugasan secara terintegrasi.</p></div>
          </div>
          <Link to="/schedule" className={cn(buttonVariants({ variant: "signal" }))}>Lihat jadwal <CalendarDays className="h-4 w-4" /></Link>
        </div>
      </section>

      <footer className="border-t bg-chalk">
        <div className="mx-auto grid max-w-7xl gap-9 px-4 py-10 sm:px-6 md:grid-cols-[1.2fr_1fr] lg:px-8">
          <div>
            <div className="flex items-center gap-3">
              <img src={pssiLogo} alt="PSSI" className="h-9 w-[68px] object-contain" />
              <img src={apssiLogo} alt="APSSI" className="h-11 w-11 object-contain" />
              <span className="font-display text-base font-extrabold">APSSI BolaID</span>
            </div>
            <p className="mt-4 max-w-lg text-xs leading-relaxed text-muted-foreground">Platform digital pembinaan sepak bola usia dini. Kemitraan PSSI dan APSSI Sulawesi Selatan.</p>
            <p className="mt-3 text-xs font-semibold text-foreground">Sekretariat APSSI Sulawesi Selatan</p>
            <p id="perlindungan-anak" className="mt-2 max-w-lg scroll-mt-24 text-xs leading-relaxed text-muted-foreground">Football Passport hanya dapat dibuka melalui akun pemain atau wali yang tertaut. QR Passport menggunakan token acak, bukan data pribadi; akses scouting memerlukan persetujuan wali.</p>
          </div>
          <div className="flex flex-col gap-3 md:items-end">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Informasi & perlindungan</p>
            <a href="#perlindungan-anak" className="text-sm font-semibold hover:text-primary">Perlindungan privasi anak</a>
            <Link to="/tournament" className="text-sm font-semibold hover:text-primary">Kompetisi & regulasi</Link>
            <Link to="/schedule" className="text-sm font-semibold hover:text-primary">Jadwal pertandingan</Link>
          </div>
          <div className="border-t pt-4 text-xs text-muted-foreground md:col-span-2">© 2026 APSSI BolaID. Hak cipta dilindungi.</div>
        </div>
      </footer>
    </div>
  );
}

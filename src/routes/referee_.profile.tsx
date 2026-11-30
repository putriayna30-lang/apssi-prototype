import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck } from "lucide-react";
import { Panel, Pill } from "@/components/kit";
import { RolePage } from "@/components/role-page";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/referee_/profile")({
  head: () => ({
    meta: [
      { title: "Profil & Lisensi · BolaID" },
      { name: "description", content: "Lisensi, level, dan riwayat." },
      { property: "og:title", content: "Profil & Lisensi · BolaID" },
      { property: "og:description", content: "Lisensi, level, dan riwayat." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PRefereeprofile,
});

function PRefereeprofile() {
  const userQ = useQuery({
    queryKey: ["referee-profile-user"],
    queryFn: async () => {
      const { data, error } = await supabase.auth.getUser();
      if (error) throw error;
      return data.user;
    },
  });
  const licensesQ = useQuery({
    queryKey: ["referee-licenses", userQ.data?.id],
    enabled: !!userQ.data,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("referee_licenses")
        .select("id, referee_user_id, referee_name, referee_id_code, license_level, region, issued_year, expiry_date, status, verified_at, rejection_reason, created_at")
        .eq("referee_user_id", userQ.data!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  if (userQ.isLoading || (!!userQ.data && licensesQ.isLoading)) {
    return (
      <RolePage
        eyebrow="Referee ID"
        title="Profil & Lisensi"
        sections={[{ title: "Lisensi & akreditasi", rows: [{ title: "Memuat lisensi…" }] }]}
      />
    );
  }
  if (userQ.isError || (!!userQ.data && licensesQ.isError)) {
    return (
      <RolePage
        eyebrow="Referee ID"
        title="Profil & Lisensi"
        sections={[{ title: "Lisensi & akreditasi", rows: [{ title: "Lisensi gagal dimuat", sub: "Coba muat ulang halaman.", tone: "danger" }] }]}
      />
    );
  }

  if (!userQ.data) return <DemoRefereeProfile />;

  const licenses = licensesQ.data ?? [];
  const licenseLabels: Record<string, string> = {
    C1_NATIONAL: "C1 Nasional",
    C2_PROVINCIAL: "C2 Provinsi",
    C3_DISTRICT: "C3 Askot",
    GRASSROOTS: "Grassroots",
  };
  const today = new Date().toISOString().slice(0, 10);
  const activeLicense = licenses.find(
    (license) => license.status === "verified" && (!license.expiry_date || license.expiry_date >= today),
  );
  const latest = licenses[0];
  const statusLabel = (status: string, expiryDate: string | null) => {
    if (status === "verified" && expiryDate && expiryDate < today) return "Kedaluwarsa";
    if (status === "verified") return "Terverifikasi";
    if (status === "rejected") return "Ditolak";
    return "Menunggu verifikasi";
  };
  const statusTone = (status: string, expiryDate: string | null): "success" | "warning" | "danger" => {
    if (status === "verified" && (!expiryDate || expiryDate >= today)) return "success";
    if (status === "pending") return "warning";
    return "danger";
  };

  return (
    <RolePage
      eyebrow={`Referee ID · ${latest?.referee_id_code ?? "Belum terdaftar"}`}
      title="Profil & Lisensi"
      stats={[
        { label: "Lisensi aktif", value: activeLicense ? licenseLabels[activeLicense.license_level] ?? activeLicense.license_level : "—" },
        { label: "Wilayah", value: latest?.region ?? "—" },
        { label: "Laga dipimpin", value: "—", sub: "data belum tersedia" },
        { label: "Rating", value: "—", sub: "data belum tersedia" },
      ]}
      sections={[
        {
          title: "Lisensi & akreditasi",
          rows: licenses.length
            ? licenses.map((license) => ({
                title: `Lisensi Wasit ${licenseLabels[license.license_level] ?? license.license_level}`,
                sub: `${license.region} · diterbitkan ${license.issued_year}${license.expiry_date ? ` · berlaku s.d. ${new Date(`${license.expiry_date}T00:00:00`).toLocaleDateString("id-ID", { month: "short", year: "numeric" })}` : ""}`,
                tag: statusLabel(license.status, license.expiry_date),
                tone: statusTone(license.status, license.expiry_date),
              }))
            : [{ title: "Belum ada lisensi wasit", sub: "Lisensi yang diajukan akan tampil di sini.", tone: "neutral" as const }],
        },
      ]}
    >
      {activeLicense && (
        <Panel className="p-3">
          <Pill tone="success"><BadgeCheck className="mr-1 h-3.5 w-3.5" /> Akreditasi wasit aktif · {licenseLabels[activeLicense.license_level] ?? activeLicense.license_level}</Pill>
        </Panel>
      )}
    </RolePage>
  );
}

function DemoRefereeProfile() {
  return (
    <RolePage
      eyebrow="Referee ID · RF-IDN-0442"
      title="Profil & Lisensi"
      stats={[
      { label: "Lisensi", value: "C2" },
      { label: "Wilayah", value: "Makassar" },
      { label: "Laga dipimpin", value: "64" },
      { label: "Rating", value: "4.7", sub: "dari panitia" }
      ]}
      sections={[
      { title: "Lisensi & sertifikasi", rows: [
        {"title": "Lisensi Wasit C2", "sub": "PSSI · berlaku s.d. Des 2027", "tag": "Aktif", "tone": "success"},
        {"title": "Kursus Laws of the Game 2026", "sub": "Selesai Agu 2026", "tag": "Terverifikasi", "tone": "success"},
        {"title": "Upgrade ke C1", "sub": "Pendaftaran Feb 2027", "tag": "Rencana", "tone": "neutral"}
      ] },
      { title: "Riwayat terakhir", rows: [
        {"title": "SSB Garuda vs SSB Pelita", "sub": "MYC 2027 · U10", "meta": "9 Nov"},
        {"title": "Akademi Celebes vs SSB Bintang", "sub": "Liga Askot", "meta": "2 Nov"}
      ] }
      ]}
    />
  );
}

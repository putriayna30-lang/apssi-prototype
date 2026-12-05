import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ChevronRight,
  Download,
  LogOut,
  ShieldCheck,
  KeyRound,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import {
  Avatar,
  Btn,
  PageHeader,
  Panel,
  Pill,
  SectionTitle,
  Segmented,
  Switch,
} from "@/components/kit";
import { roles, useRole, type RoleId } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { disciplineSupabase as supabase } from "@/integrations/supabase/discipline.types";
import { buttonVariants } from "@/components/kit";

export const Route = createFileRoute("/account")({
  head: () => ({
    meta: [
      { title: "Akun & Peran · BolaID" },
      {
        name: "description",
        content: "Satu akun untuk semua peran: orang tua, pelatih, wasit, dan lainnya.",
      },
      { property: "og:title", content: "Akun & Peran · BolaID" },
      { property: "og:description", content: "Kelola peran, keamanan, notifikasi, dan data Anda." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AccountPage,
});

function AccountPage() {
  const { role, setRole } = useRole();
  const navigate = useNavigate();
  const [authUserId, setAuthUserId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthUserId(session?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  const accountQuery = useQuery({
    queryKey: ["account-profile", authUserId],
    enabled: typeof window !== "undefined" && authUserId !== undefined,
    queryFn: async () => {
      if (!authUserId) return null;
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user || authData.user.id !== authUserId) return null;

      const user = authData.user;
      const today = new Date().toISOString().slice(0, 10);
      const [profileResult, roleResult, membershipResult, linkResult, refereeResult, officialResult] =
        await Promise.all([
          supabase
            .from("profiles")
            .select("id, display_name, created_at, updated_at")
            .eq("id", user.id)
            .maybeSingle(),
          supabase.from("user_roles").select("role").eq("user_id", user.id),
          supabase
            .from("club_members")
            .select("club_id, role, club:clubs(name, city)")
            .eq("user_id", user.id),
          supabase
            .from("player_links")
            .select(
              "player_id, relation, player:players(id, full_name, football_id, category, team, club_id)",
            )
            .eq("user_id", user.id),
          supabase
            .from("referee_licenses")
            .select("id, license_level, status")
            .eq("referee_user_id", user.id)
            .eq("status", "verified"),
          supabase
            .from("apssi_officials")
            .select("id, chapter_id, position, sk_number, tenure_start, tenure_end, status")
            .eq("user_id", user.id)
            .eq("status", "active")
            .lte("tenure_start", today)
            .gte("tenure_end", today)
            .order("tenure_start", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);
      for (const result of [
        profileResult,
        roleResult,
        membershipResult,
        linkResult,
        refereeResult,
        officialResult,
      ]) {
        if (result.error) throw result.error;
      }

      const chapterResult = officialResult.data
        ? await supabase
            .from("apssi_chapters")
            .select("id, name, level, city_regency")
            .eq("id", officialResult.data.chapter_id)
            .maybeSingle()
        : null;
      if (chapterResult?.error) throw chapterResult.error;

      return {
        user,
        profile: profileResult.data,
        roles: roleResult.data ?? [],
        memberships: membershipResult.data ?? [],
        links: linkResult.data ?? [],
        refereeLicenses: refereeResult.data ?? [],
        official: officialResult.data
          ? { ...officialResult.data, chapter: chapterResult?.data ?? null }
          : null,
      };
    },
  });
  const [prefs, setPrefs] = useState({
    whatsapp: true,
    email: false,
    reminder: true,
    weekly: true,
  });
  const [lang, setLang] = useState<"id" | "en">("id");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordPending, setPasswordPending] = useState(false);

  const pick = (id: RoleId) => {
    if (!activeRoleIds.includes(id)) return;
    const r = roles.find((x) => x.id === id);
    const firstTab = r?.tabs[0];
    if (!r || !firstTab) return;
    setRole(id);
    if (firstTab.search?.section) {
      navigate({ to: "/apssi", search: firstTab.search });
    } else {
      navigate({ to: firstTab.to });
    }
  };

  const prefRows: { key: keyof typeof prefs; label: string; sub: string }[] = [
    { key: "whatsapp", label: "WhatsApp", sub: "Pengingat jadwal & tagihan" },
    { key: "email", label: "Email", sub: "Ringkasan & kuitansi" },
    { key: "reminder", label: "Pengingat H-1", sub: "Sehari sebelum latihan/laga" },
    { key: "weekly", label: "Ringkasan mingguan", sub: "Setiap Senin pagi" },
  ];

  const account = accountQuery.data;
  const activeRoleIds: RoleId[] = account
    ? [
        ...new Set<RoleId>([
          ...(account.roles.some((item) => item.role === "admin") ? ["association" as RoleId] : []),
          ...(account.roles.some((item) => item.role === "organizer") ? ["organizer" as RoleId] : []),
          ...(account.roles.some((item) => item.role === "coach") ? ["coach" as RoleId] : []),
          ...(account.official ? ["apssi_officer" as RoleId] : []),
          ...(account.memberships.some((item) => ["admin", "owner", "staff"].includes(item.role))
            ? ["ssb" as RoleId]
            : []),
          ...(account.memberships.some((item) => item.role === "coach") ? ["coach" as RoleId] : []),
          ...(account.links.some((item) => item.relation === "parent") ? ["parent" as RoleId] : []),
          ...(account.links.some((item) => item.relation === "self") ? ["player" as RoleId] : []),
          ...(account.refereeLicenses.length > 0 ? ["referee" as RoleId] : []),
        ]),
      ]
    : [];

  const downloadAccountData = () => {
    if (!account || typeof window === "undefined") return;
    const payload = {
      exported_at: new Date().toISOString(),
      profile: {
        user_id: account.user.id,
        full_name: account.profile?.display_name || null,
        email: account.user.email ?? null,
        phone: account.user.phone ?? null,
        created_at: account.profile?.created_at ?? null,
      },
      active_roles: activeRoleIds.map((id) => ({
        id,
        label: roles.find((item) => item.id === id)?.label,
      })),
      club_memberships: account.memberships.map(({ club_id, role, club }) => ({
        club_id,
        club_name: club?.name ?? null,
        city: club?.city ?? null,
        role,
      })),
      player_links: account.links.map(({ player_id, relation, player }) => ({
        player_id,
        relation,
        full_name: player?.full_name ?? null,
        football_id: player?.football_id ?? null,
        category: player?.category ?? null,
        club_id: player?.club_id ?? null,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `apssi-bolaid-data-${account.user.id}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success("Data akun berhasil diunduh");
  };

  const updatePassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (newPassword.length < 6) {
      toast.error("Kata sandi minimal 6 karakter");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Konfirmasi kata sandi tidak cocok");
      return;
    }
    setPasswordPending(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setPasswordPending(false);
    if (error) {
      toast.error("Kata sandi tidak dapat diperbarui", { description: error.message });
      return;
    }
    setNewPassword("");
    setConfirmPassword("");
    toast.success("Kata sandi berhasil diperbarui");
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Akun" title="Akun & Peran" />

      {accountQuery.isPending ? (
        <Panel>
          <p className="text-sm text-muted-foreground">Memuat profil akun...</p>
        </Panel>
      ) : accountQuery.isError ? (
        <Panel>
          <p className="text-sm text-destructive">
            Profil akun gagal dimuat. Coba muat ulang halaman.
          </p>
        </Panel>
      ) : !account ? (
        <Panel className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
          <UserRound className="h-8 w-8 text-muted-foreground" />
          <div className="flex-1">
            <p className="font-display text-lg font-bold">Masuk untuk mengelola akun</p>
            <p className="text-sm text-muted-foreground">
              Profil, peran, dan data hanya tersedia setelah autentikasi.
            </p>
          </div>
          <Link
            to="/auth"
            search={{ redirect: "/account", mode: undefined, recovery: false }}
            className={buttonVariants({ variant: "signal" })}
          >
            Masuk / Daftar
          </Link>
        </Panel>
      ) : (
        <Panel className="flex items-center gap-4">
          <Avatar
            initials={(account.profile?.display_name || account.user.email || "A")
              .slice(0, 2)
              .toUpperCase()}
            className="h-14 w-14 text-lg"
            tone="signal"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-xl font-bold">
              {account.profile?.display_name || "Nama belum diatur"}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {account.user.email || "Email tidak tersedia"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Telepon: {account.user.phone || "Belum ditambahkan"}
            </p>
          </div>
          {account.user.email_confirmed_at && <Pill tone="success">Email terverifikasi</Pill>}
        </Panel>
      )}

      {account?.official && (
        <Panel className="mt-4 border-primary/30 bg-primary/5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <Pill tone="signal">Pengurus APSSI</Pill>
              <h2 className="mt-2 font-display text-lg font-bold">
                {account.official.position.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase())}
              </h2>
              <p className="text-sm text-muted-foreground">
                {account.official.chapter?.name ?? "Wilayah tidak ditemukan"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                SK {account.official.sk_number} · {new Date(`${account.official.tenure_start}T00:00:00`).getFullYear()}–{new Date(`${account.official.tenure_end}T00:00:00`).getFullYear()}
              </p>
            </div>
            <Link
              to="/apssi"
              search={{ section: "chapters" }}
              className={buttonVariants({ variant: "signal" })}
            >
              Buka Portal APSSI
            </Link>
          </div>
        </Panel>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel>
          <SectionTitle eyebrow="Satu akun, banyak peran" title="Peran saya" />
          {account && activeRoleIds.length > 0 ? (
            <ul className="grid gap-1.5">
              {activeRoleIds.map((id) => {
                const r = roles.find((item) => item.id === id);
                if (!r) return null;
                const Icon = r.icon;
                const on = r.id === role.id;
                return (
                  <li key={r.id}>
                    <button
                      onClick={() => pick(r.id)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                        on ? "bg-secondary" : "hover:bg-muted",
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                          on ? "bg-signal text-signal-foreground" : "bg-muted",
                        )}
                      >
                        <Icon className="h-[18px] w-[18px]" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold leading-tight">{r.label}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {r.product} · {r.person}
                        </span>
                      </span>
                      {on ? (
                        <Check className="h-4 w-4 text-primary" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
              {account
                ? "Belum ada peran aktif yang terhubung ke akun ini. Hubungi administrator asosiasi atau SSB."
                : "Masuk untuk melihat peran yang terhubung ke akun Anda."}
            </p>
          )}
          {account && (
            <p className="mt-3 text-xs text-muted-foreground">
              Hanya peran dan keanggotaan yang terdaftar untuk akun ini yang dapat dipilih.
            </p>
          )}
        </Panel>

        <div className="space-y-4">
          <Panel>
            <SectionTitle eyebrow="Pengingat" title="Notifikasi" />
            <ul className="divide-y">
              {prefRows.map((p) => (
                <li key={p.key} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{p.label}</p>
                    <p className="text-xs text-muted-foreground">{p.sub}</p>
                  </div>
                  <Switch
                    label={p.label}
                    checked={prefs[p.key]}
                    onChange={(v) => setPrefs((s) => ({ ...s, [p.key]: v }))}
                  />
                </li>
              ))}
            </ul>
          </Panel>

          <Panel>
            <SectionTitle eyebrow="Tampilan" title="Bahasa" />
            <Segmented
              value={lang}
              onChange={(v) => {
                setLang(v);
                if (v === "en")
                  toast("Bahasa Inggris segera hadir", {
                    description: "Prototipe ini baru tersedia dalam Bahasa Indonesia.",
                  });
              }}
              options={[
                { value: "id", label: "Bahasa Indonesia" },
                { value: "en", label: "English" },
              ]}
            />
          </Panel>

          <Panel>
            <SectionTitle eyebrow="Keamanan & data" title="Privasi" />
            <ul className="divide-y">
              <li>
                <form className="space-y-3 py-3" onSubmit={updatePassword}>
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-muted-foreground" />
                    <p className="text-sm font-semibold">Ganti kata sandi</p>
                  </div>
                  <label
                    className="block text-xs font-semibold text-muted-foreground"
                    htmlFor="new-password"
                  >
                    Kata sandi baru
                  </label>
                  <input
                    id="new-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={6}
                    required
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                  />
                  <label
                    className="block text-xs font-semibold text-muted-foreground"
                    htmlFor="confirm-password"
                  >
                    Konfirmasi kata sandi
                  </label>
                  <input
                    id="confirm-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={6}
                    required
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                  />
                  <button
                    type="submit"
                    disabled={!account || passwordPending}
                    className={buttonVariants({ variant: "signal", size: "sm" })}
                  >
                    {passwordPending ? "Menyimpan..." : "Perbarui kata sandi"}
                  </button>
                </form>
              </li>
              <li>
                <Link to="/parent/consent" className="flex w-full items-center gap-3 py-2.5">
                  <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                  <span className="flex-1 text-sm font-semibold">Izin data anak</span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </Link>
              </li>
              <li>
                <button
                  className="flex w-full items-center gap-3 py-2.5 text-left"
                  onClick={downloadAccountData}
                  disabled={!account}
                >
                  <Download className="h-4 w-4 text-muted-foreground" />
                  <span className="flex-1 text-sm font-semibold">Unduh data saya</span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </button>
              </li>
            </ul>
          </Panel>

          {account && <SessionPanel email={account.user.email ?? ""} />}
        </div>
      </div>
    </div>
  );
}

function SessionPanel({ email }: { email: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return (
    <Panel>
      <p className="text-xs text-muted-foreground">Masuk sebagai</p>
      <p className="truncate text-sm font-semibold">{email}</p>
      <Btn
        variant="outline"
        className="mt-3 w-full"
        onClick={async () => {
          await queryClient.cancelQueries();
          queryClient.clear();
          await supabase.auth.signOut();
          navigate({ to: "/auth", search: { redirect: undefined, mode: undefined, recovery: false }, replace: true });
        }}
      >
        <LogOut className="h-4 w-4" /> Keluar
      </Btn>
    </Panel>
  );
}

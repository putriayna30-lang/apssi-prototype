import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import { ParentLinkClaimDialog } from "@/components/parent-link-claim";
import { CoachApssiKta } from "@/components/coach-apssi-kta";
import { SsbOnboarding } from "@/routes/ssb";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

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

type RoleApplicationStatus = {
  role_key: string;
  status: "pending" | "verified" | "rejected" | "suspended";
  authority_type: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
};

type RoleStatusRpcClient = {
  rpc: (
    functionName: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

type NotificationPreferences = {
  whatsapp: boolean;
  email: boolean;
  reminder: boolean;
  weekly: boolean;
};

const DEFAULT_PREFERENCES: NotificationPreferences = {
  whatsapp: true,
  email: false,
  reminder: true,
  weekly: true,
};

const onboardingIntentLabels: Record<string, string> = {
  parent: "Wali / Orang Tua",
  player: "Pemain",
  scout: "Pemantau Bakat",
  coach: "Pelatih",
  club_admin: "Pengurus SSB",
  referee: "Wasit",
  general: "Umum / Belum menentukan",
};

function parsePreferences(value: unknown): NotificationPreferences {
  const saved = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    whatsapp: typeof saved["whatsapp"] === "boolean" ? saved["whatsapp"] : DEFAULT_PREFERENCES.whatsapp,
    email: typeof saved["email"] === "boolean" ? saved["email"] : DEFAULT_PREFERENCES.email,
    reminder: typeof saved["reminder"] === "boolean" ? saved["reminder"] : DEFAULT_PREFERENCES.reminder,
    weekly: typeof saved["weekly"] === "boolean" ? saved["weekly"] : DEFAULT_PREFERENCES.weekly,
  };
}

function AccountPage() {
  const { role } = useRole();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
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
      const [
        profileResult,
        onboardingResult,
        roleResult,
        membershipResult,
        linkResult,
        refereeResult,
        officialResult,
        scoutResult,
        coachKtaResult,
        roleApplicationResult,
      ] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase
          .from("account_onboarding")
          .select("selected_intent, completed_at")
          .eq("user_id", user.id)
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
        supabase
          .from("scout_profiles")
          .select("verification_status")
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("coach_apssi_profiles")
          .select("registration_status, updated_at")
          .eq("coach_user_id", user.id)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        (supabase as unknown as RoleStatusRpcClient).rpc("get_account_role_status", {
          p_user_id: user.id,
        }),
      ]);
      for (const result of [
        profileResult,
        onboardingResult,
        roleResult,
        membershipResult,
        linkResult,
        refereeResult,
        officialResult,
        scoutResult,
        coachKtaResult,
        roleApplicationResult,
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

      const profile = profileResult.data as
        (NonNullable<typeof profileResult.data> & { preferences?: unknown }) | null;
      const savedPreferences =
        profile?.preferences && typeof profile.preferences === "object"
          ? (profile.preferences as Record<string, unknown>)
          : {};

      return {
        user,
        profile: profile
          ? {
              ...profile,
              contactPhone:
                typeof savedPreferences["contact_phone"] === "string"
                  ? savedPreferences["contact_phone"]
                  : "",
              preferences: parsePreferences(profile.preferences),
            }
          : null,
        onboarding: onboardingResult.data,
        roles: roleResult.data ?? [],
        memberships: membershipResult.data ?? [],
        links: linkResult.data ?? [],
        refereeLicenses: refereeResult.data ?? [],
        scoutProfile: scoutResult.data,
        coachKta: coachKtaResult.data,
        roleApplication:
          roleApplicationResult.error || !roleApplicationResult.data
            ? null
            : (roleApplicationResult.data as RoleApplicationStatus),
        official: officialResult.data
          ? { ...officialResult.data, chapter: chapterResult?.data ?? null }
          : null,
      };
    },
  });
  const [prefs, setPrefs] = useState<NotificationPreferences>(DEFAULT_PREFERENCES);
  const [displayName, setDisplayName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [lang, setLang] = useState<"id" | "en">("id");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordPending, setPasswordPending] = useState(false);

  const pick = (id: RoleId) => {
    if (!activeRoleIds.includes(id)) {
      toast.error("Peran ini belum aktif untuk akun Anda.");
      return;
    }
    const r = roles.find((x) => x.id === id);
    const firstTab = r?.tabs[0];
    if (!r || !firstTab) return;
    if (firstTab.search?.section) {
      navigate({ to: "/apssi", search: firstTab.search });
    } else {
      navigate({ to: firstTab.to });
    }
  };

  const prefRows: { key: keyof NotificationPreferences; label: string; sub: string }[] = [
    { key: "whatsapp", label: "WhatsApp", sub: "Pengingat jadwal & tagihan" },
    { key: "email", label: "Email", sub: "Ringkasan & kuitansi" },
    { key: "reminder", label: "Pengingat H-1", sub: "Sehari sebelum latihan/laga" },
    { key: "weekly", label: "Ringkasan mingguan", sub: "Setiap Senin pagi" },
  ];

  const account = accountQuery.data;
  const accountUserId = account?.user.id;
  const accountDisplayName = account?.profile?.display_name;
  const accountPhone =
    account?.profile?.contactPhone ||
    (typeof account?.user.user_metadata?.["phone"] === "string"
      ? account.user.user_metadata["phone"]
      : account?.user.phone) ||
    "";
  const accountPreferences = account?.profile?.preferences;
  useEffect(() => {
    if (!accountUserId) return;
    setDisplayName(accountDisplayName ?? "");
    setPhoneNumber(accountPhone ?? "");
  }, [accountDisplayName, accountPhone, accountUserId]);
  useEffect(() => {
    if (accountUserId) setPrefs(accountPreferences ?? DEFAULT_PREFERENCES);
  }, [accountPreferences, accountUserId]);

  const activeRoleIds: RoleId[] = account
    ? [
        ...new Set<RoleId>([
          ...(account.roles.some((item) => item.role === "admin") ? ["association" as RoleId] : []),
          ...(account.roles.some((item) => item.role === "organizer")
            ? ["organizer" as RoleId]
            : []),
          ...(account.roles.some((item) => item.role === "coach") ? ["coach" as RoleId] : []),
          ...(account.coachKta?.registration_status === "registered" ? ["coach" as RoleId] : []),
          ...(account.official ? ["apssi_officer" as RoleId] : []),
          ...(account.memberships.some((item) => ["admin", "owner", "staff"].includes(item.role))
            ? ["ssb" as RoleId]
            : []),
          ...(account.memberships.some((item) => item.role === "coach") ? ["coach" as RoleId] : []),
          ...(account.links.some((item) => item.relation === "parent") ? ["parent" as RoleId] : []),
          ...(account.links.some((item) => item.relation === "self") ? ["player" as RoleId] : []),
          ...(account.refereeLicenses.length > 0 ? ["referee" as RoleId] : []),
          ...(account.scoutProfile?.verification_status === "verified" ? ["scout" as RoleId] : []),
        ]),
      ]
    : [];
  const canLinkEntities =
    account?.roleApplication?.status === "verified" || activeRoleIds.length > 0;
  const singleActiveRole = activeRoleIds.length === 1
    ? roles.find((item) => item.id === activeRoleIds[0])
    : undefined;
  const getDynamicRoleSubtitle = (roleId: RoleId) => {
    const userName =
      account?.profile?.display_name || account?.user.email?.split("@")[0] || "";
    if (!account) return roles.find((item) => item.id === roleId)?.desc ?? "";
    if (roleId === "coach") {
      const membership = account.memberships.find(
        (item) => item.role === "coach" || item.role === "admin",
      );
      return membership?.club?.name
        ? `Afiliasi: ${membership.club.name}`
        : `Pelatih Mandiri · ${userName}`;
    }
    if (roleId === "ssb") {
      const membership = account.memberships.find((item) =>
        ["admin", "owner", "staff"].includes(item.role),
      );
      return membership?.club?.name
        ? `Manajemen ${membership.club.name}`
        : `Admin SSB · ${userName}`;
    }
    if (roleId === "referee") {
      const license = account.refereeLicenses[0];
      return license
        ? `Lisensi ${license.license_level} · ${userName}`
        : `Wasit Terakreditasi · ${userName}`;
    }
    if (roleId === "parent") {
      return account.links.length > 0
        ? `${account.links.length} Pemain Tertaut`
        : `Wali Pemain · ${userName}`;
    }
    if (roleId === "apssi_officer") {
      return account.official?.position ?? "Pengurus APSSI";
    }
    return userName ? `Akun: ${userName}` : roles.find((item) => item.id === roleId)?.desc ?? "";
  };

  const saveProfileMutation = useMutation({
    mutationFn: async () => {
      if (!account) throw new Error("Masuk untuk memperbarui profil.");
      const name = displayName.trim();
      const phone = phoneNumber.trim();
      if (!name) throw new Error("Nama lengkap wajib diisi.");
      if (!phone) throw new Error("Nomor WhatsApp/telepon wajib diisi.");

      const { error: profileError } = await supabase
        .from("profiles")
        .update({
          display_name: name,
          preferences: { ...prefs, contact_phone: phone },
        } as never)
        .eq("id", account.user.id);
      if (profileError) throw profileError;

      const { error: metadataError } = await supabase.auth.updateUser({ data: { phone } });
      if (metadataError) throw metadataError;
      return { phone };
    },
    onSuccess: async ({ phone }) => {
      await queryClient.invalidateQueries({ queryKey: ["account-profile", account?.user.id] });
      setPhoneNumber(phone);
      toast.success("Profil berhasil diperbarui.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const savePreferencesMutation = useMutation({
    mutationFn: async (preferences: NotificationPreferences) => {
      if (!account) throw new Error("Masuk untuk menyimpan preferensi.");
      const { error } = await supabase
        .from("profiles")
        .update({ preferences: { ...preferences, contact_phone: accountPhone } } as never)
        .eq("id", account.user.id);
      if (error) throw error;
      return preferences;
    },
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["account-profile", account?.user.id] }),
    onError: (error: Error) => {
      setPrefs(account?.profile?.preferences ?? DEFAULT_PREFERENCES);
      toast.error("Preferensi notifikasi gagal disimpan.", { description: error.message });
    },
  });

  const updatePreference = (key: keyof NotificationPreferences, value: boolean) => {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    savePreferencesMutation.mutate(next);
  };

  const downloadAccountData = () => {
    if (!account || typeof window === "undefined") return;
    const payload = {
      exported_at: new Date().toISOString(),
      profile: {
        user_id: account.user.id,
        bola_id: account.profile?.bola_id ?? null,
        full_name: account.profile?.display_name || null,
        email: account.user.email ?? null,
        phone: accountPhone || null,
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
            <p className="mt-1 font-mono text-xs font-semibold text-primary">
              BolaID: {account.profile?.bola_id ?? "Belum tersedia"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Telepon: {accountPhone || "Belum ditambahkan"}
            </p>
          </div>
          {account.user.email_confirmed_at && <Pill tone="success">Email terverifikasi</Pill>}
        </Panel>
      )}

      {account && (
        <Panel className="mt-4">
          <SectionTitle eyebrow="Profil" title="Informasi pribadi" />
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              saveProfileMutation.mutate();
            }}
          >
            <label className="grid gap-1.5 text-xs font-semibold text-muted-foreground">
              Nama lengkap
              <input
                type="text"
                autoComplete="name"
                required
                maxLength={120}
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                className="h-10 rounded-md border bg-background px-3 text-sm font-normal text-foreground"
              />
            </label>
            <label className="grid gap-1.5 text-xs font-semibold text-muted-foreground">
              Nomor WhatsApp / telepon
              <input
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                required
                value={phoneNumber}
                onChange={(event) => setPhoneNumber(event.target.value)}
                className="h-10 rounded-md border bg-background px-3 text-sm font-normal text-foreground"
              />
              <span className="font-normal">
                Nomor aktif untuk menerima pemberitahuan jadwal dan kuitansi.
              </span>
            </label>
            <div className="sm:col-span-2">
              <Btn type="submit" disabled={saveProfileMutation.isPending}>
                {saveProfileMutation.isPending ? "Menyimpan…" : "Simpan Profil"}
              </Btn>
            </div>
          </form>
        </Panel>
      )}

      {account?.official && (
        <Panel className="mt-4 border-primary/30 bg-primary/5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <Pill tone="signal">Pengurus APSSI</Pill>
              <h2 className="mt-2 font-display text-lg font-bold">
                {account.official.position
                  .replaceAll("_", " ")
                  .replace(/\b\w/g, (letter) => letter.toUpperCase())}
              </h2>
              <p className="text-sm text-muted-foreground">
                {account.official.chapter?.name ?? "Wilayah tidak ditemukan"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                SK {account.official.sk_number} ·{" "}
                {new Date(`${account.official.tenure_start}T00:00:00`).getFullYear()}–
                {new Date(`${account.official.tenure_end}T00:00:00`).getFullYear()}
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
        <div className="space-y-4">
          <Panel>
            <SectionTitle
              eyebrow={
                activeRoleIds.length === 1
                  ? "Identitas & Hak Akses"
                  : activeRoleIds.length > 1
                    ? "Multi-Peran Terdaftar"
                    : "Satu akun, banyak peran"
              }
              title="Peran saya"
            />
            {account && activeRoleIds.length > 0 ? (
              activeRoleIds.length === 1 && singleActiveRole ? (
                <div className="rounded-xl border border-primary/20 bg-primary/[0.04] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-signal text-signal-foreground">
                        <singleActiveRole.icon className="h-[18px] w-[18px]" />
                      </span>
                      <div>
                        <p className="font-display text-base font-bold">{singleActiveRole.label}</p>
                        <p className="text-xs text-muted-foreground">
                          {getDynamicRoleSubtitle(singleActiveRole.id)}
                        </p>
                      </div>
                    </div>
                    <Pill tone="signal">Peran Aktif Tunggal</Pill>
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground">
                    Akun Anda terdaftar dengan 1 peran aktif resmi: {singleActiveRole.label}. Fitur alih
                    workspace dinonaktifkan untuk akun peran tunggal demi menjaga integritas data.
                    Untuk menambah peran (Pelatih, Wasit, Staf SSB, atau Wali), lengkapi pengajuan di
                    Pusat Pengajuan & Klaim Peran di bawah.
                  </p>
                  <Btn type="button" className="mt-4" onClick={() => pick(singleActiveRole.id)}>
                    Buka Workspace {singleActiveRole.label}
                  </Btn>
                </div>
              ) : activeRoleIds.length > 1 ? (
                <ul className="grid gap-1.5">
                {activeRoleIds.map((id) => {
                  const r = roles.find((item) => item.id === id);
                  if (!r) return null;
                  const Icon = r.icon;
                  const on = r.id === role.id;
                  return (
                    <li key={r.id}>
                      <button
                        type="button"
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
                            {getDynamicRoleSubtitle(r.id)}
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
              ) : null
            ) : account ? (
              <div className="rounded-xl border border-primary/20 bg-primary/[0.04] p-4">
                <p className="text-sm font-bold">Aktifkan akses BolaID Anda</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Belum ada peran resmi yang tertaut. Mendaftarkan SSB atau melengkapi pengajuan
                  lisensi tetap tersedia melalui pusat pengajuan.
                </p>
                {!canLinkEntities && (
                  <p className="mt-2 text-sm text-muted-foreground">
                    Penautan profil pemain/anak tersedia setelah akun terverifikasi atau peran aktif.
                  </p>
                )}
              </div>
            ) : (
              <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
                Masuk untuk melihat peran yang terhubung ke akun Anda.
              </p>
            )}
            {account && activeRoleIds.length > 1 && (
              <p className="mt-3 text-xs text-muted-foreground">
                Hanya peran dan keanggotaan yang terdaftar untuk akun ini yang dapat dipilih.
              </p>
            )}
          </Panel>

          {account && (
            <section aria-label="Pusat Pengajuan dan Klaim Peran">
              <SectionTitle eyebrow="Aktivasi akun" title="Pusat Pengajuan & Klaim Peran" />
              {account.onboarding?.selected_intent && (
                <div className="mb-3 rounded-lg border border-warning/30 bg-warning/5 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase text-muted-foreground">Peran terkunci</p>
                      <p className="mt-1 text-sm font-bold">
                        {onboardingIntentLabels[account.onboarding.selected_intent] ?? "Umum"}
                      </p>
                    </div>
                    {account.roleApplication?.status === "pending" ? (
                      <Pill tone="warning">Menunggu Verifikasi</Pill>
                    ) : account.roleApplication?.status === "rejected" ? (
                      <Pill tone="danger">Pengajuan Ditolak</Pill>
                    ) : account.roleApplication?.status === "suspended" ? (
                      <Pill tone="danger">Akses Ditangguhkan</Pill>
                    ) : account.roleApplication?.status === "verified" ? (
                      <Pill tone="success">Verifikasi Selesai</Pill>
                    ) : (
                      <Pill tone="neutral">Belum Memiliki Pengajuan</Pill>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {account.roleApplication?.status === "pending"
                      ? "Pilihan sudah dikunci. Fitur peran akan terbatas sampai otoritas menyelesaikan verifikasi."
                      : account.roleApplication?.status === "rejected"
                        ? `Pengajuan memerlukan peninjauan ulang: ${account.roleApplication.rejection_reason || "Belum ada alasan ditampilkan."}`
                        : account.roleApplication?.status === "verified"
                          ? "Verifikasi resmi tercatat. Fitur tersedia sesuai role aktif yang terhubung."
                          : "Pilihan ini belum memberikan hak akses. Lengkapi pengajuan terkait pada pusat klaim peran."}
                  </p>
                </div>
              )}
              <div className="grid gap-2 sm:grid-cols-2">
                {canLinkEntities && (
                  <div className="flex min-h-36 flex-col items-start rounded-xl border bg-card p-3">
                    <UserRound className="h-5 w-5 text-primary" />
                    <h3 className="mt-2 text-sm font-bold">Klaim Pemain / Anak</h3>
                    <p className="mt-1 flex-1 text-xs text-muted-foreground">
                      Tautkan Football ID pemain ke akun wali atau pemain.
                    </p>
                    <div className="mt-3">
                      <ParentLinkClaimDialog
                        userId={account.user.id}
                        triggerLabel="Mulai klaim"
                      />
                    </div>
                  </div>
                )}
                {!activeRoleIds.includes("ssb") && (
                  <div className="sm:col-span-2">
                    <SsbOnboarding userId={account.user.id} />
                  </div>
                )}
                <div className="sm:col-span-2">
                  <CoachApssiKta />
                </div>
                <div className="flex min-h-36 flex-col items-start rounded-xl border bg-card p-3">
                  <ShieldCheck className="h-5 w-5 text-primary" />
                  <h3 className="mt-2 text-sm font-bold">Lisensi Wasit & Scout</h3>
                  <p className="mt-1 flex-1 text-xs text-muted-foreground">
                    Kelola lisensi wasit atau ajukan verifikasi pemantau bakat.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <RoleApplicationDialog
                      roleName="Wasit"
                      description="Akses wasit diberikan setelah lisensi resmi dan penugasan diverifikasi. Hubungi pengurus federasi untuk proses akreditasi."
                      triggerLabel="Info lisensi wasit"
                    />
                    <RoleApplicationDialog
                      roleName="Scout"
                      description="Akses scouting hanya tersedia bagi pemantau bakat dengan profil dan verifikasi resmi. Hubungi pengurus asosiasi untuk proses verifikasi."
                      triggerLabel="Info akun scout"
                    />
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>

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
                    onChange={(value) => updatePreference(p.key, value)}
                    disabled={!account || savePreferencesMutation.isPending}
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
              {(!account || canLinkEntities) && <li>
                {account && activeRoleIds.includes("parent") ? (
                  <Link to="/parent/consent" className="flex w-full items-center gap-3 py-2.5">
                    <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                    <span className="flex-1 text-sm font-semibold">Izin data anak</span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </Link>
                ) : account ? (
                  <ParentLinkClaimDialog userId={account.user.id}>
                    <button className="flex w-full items-center gap-3 py-2.5 text-left">
                      <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                      <span className="flex-1 text-sm font-semibold">
                        Tautkan anak untuk mengatur izin data
                      </span>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </button>
                  </ParentLinkClaimDialog>
                ) : (
                  <Link to="/auth" search={{ redirect: "/account" }} className="flex w-full items-center gap-3 py-2.5">
                    <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                    <span className="flex-1 text-sm font-semibold">Masuk untuk menautkan anak</span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </Link>
                )}
              </li>}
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

function RoleApplicationDialog({
  roleName,
  description,
  triggerLabel,
}: {
  roleName: string;
  description: string;
  triggerLabel?: string;
}) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Btn type="button" size="sm" variant="outline">
          {triggerLabel ?? `Info pengajuan ${roleName}`}
        </Btn>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pengajuan peran {roleName}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <p className="text-xs text-muted-foreground">
          Dialog ini tidak mengaktifkan role. Hak akses workspace hanya diberikan setelah data dan
          kredensial resmi diverifikasi oleh pengurus terkait.
        </p>
      </DialogContent>
    </Dialog>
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
          navigate({
            to: "/auth",
            search: { redirect: undefined, mode: undefined, recovery: false },
            replace: true,
          });
        }}
      >
        <LogOut className="h-4 w-4" /> Keluar
      </Btn>
    </Panel>
  );
}

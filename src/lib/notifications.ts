import { useEffect, useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import type { AppPath, RoleId } from "@/lib/roles";
import { supabase } from "@/integrations/supabase/client";

export type NoticeKind = "jadwal" | "tagihan" | "izin" | "turnamen" | "laporan" | "sistem";

export type Notice = {
  id: string;
  kind: NoticeKind;
  title: string;
  body: string;
  when: string;
  to?: AppPath;
  unread: boolean;
};

const EMPTY_READ_IDS = new Set<string>();
const listeners = new Set<() => void>();
const readIdsByUser = new Map<string, Set<string>>();
const loadedUsers = new Set<string>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getReadIds(userId: string | null) {
  if (!userId || typeof window === "undefined") return EMPTY_READ_IDS;
  if (!loadedUsers.has(userId)) {
    loadedUsers.add(userId);
    try {
      const saved = window.localStorage.getItem(readStorageKey(userId));
      const ids = saved ? (JSON.parse(saved) as unknown) : [];
      readIdsByUser.set(
        userId,
        new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : []),
      );
    } catch {
      readIdsByUser.set(userId, new Set());
    }
  }
  return readIdsByUser.get(userId) ?? EMPTY_READ_IDS;
}

function readStorageKey(userId: string) {
  return `apssi-bolaid.notifications.read.${userId}`;
}

export function markRead(userId: string | null, ids: string[]) {
  if (!userId || !ids.length || typeof window === "undefined") return;
  const next = new Set(getReadIds(userId));
  ids.forEach((id) => next.add(id));
  readIdsByUser.set(userId, next);
  loadedUsers.add(userId);
  try {
    window.localStorage.setItem(readStorageKey(userId), JSON.stringify([...next]));
  } catch {
    // Keep the in-memory state when browser storage is unavailable.
  }
  listeners.forEach((listener) => listener());
}

const relativeWhen = (value: string) => {
  const seconds = Math.round((new Date(value).getTime() - Date.now()) / 1000);
  const absolute = Math.abs(seconds);
  const [amount, unit] =
    absolute < 60
      ? [Math.round(seconds), "second"]
      : absolute < 3600
        ? [Math.round(seconds / 60), "minute"]
        : absolute < 86400
          ? [Math.round(seconds / 3600), "hour"]
          : [Math.round(seconds / 86400), "day"];
  return new Intl.RelativeTimeFormat("id", { numeric: "auto" }).format(
    amount,
    unit as Intl.RelativeTimeFormatUnit,
  );
};

const notice = (
  id: string,
  kind: NoticeKind,
  title: string,
  body: string,
  createdAt: string,
  to: AppPath,
): Notice => ({ id, kind, title, body, when: relativeWhen(createdAt), to, unread: true });

function dayBounds() {
  const today = new Date();
  return {
    start: new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString(),
    end: new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).toISOString(),
  };
}

async function getPlayerNotifications(userId: string, roleId: "parent" | "player") {
  const { data: links, error: linksError } = await supabase
    .from("player_links")
    .select("player_id, relation")
    .eq("user_id", userId);
  if (linksError) throw linksError;
  const relevantLinks = (links ?? []).filter((link) =>
    roleId === "parent" ? ["parent", "guardian"].includes(link.relation) : link.relation === "self",
  );
  const playerIds = [...new Set(relevantLinks.map((link) => link.player_id))];
  if (!playerIds.length) return [];

  const [invoiceResult, requestResult] = await Promise.all([
    supabase
      .from("invoices")
      .select("id, title, due_date, created_at")
      .in("player_id", playerIds)
      .eq("status", "pending")
      .order("due_date")
      .limit(20),
    roleId === "parent"
      ? supabase
          .from("scout_contact_requests")
          .select("id, purpose, created_at")
          .in("player_id", playerIds)
          .eq("status", "pending")
          .order("created_at", { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (invoiceResult.error) throw invoiceResult.error;
  if (requestResult.error) throw requestResult.error;

  const invoices = (invoiceResult.data ?? []).map((invoice) =>
    notice(
      `invoice:${invoice.id}`,
      "tagihan",
      invoice.title,
      `Tagihan menunggu pembayaran. Jatuh tempo ${new Date(`${invoice.due_date}T00:00:00`).toLocaleDateString("id-ID")}.`,
      invoice.created_at,
      "/payments",
    ),
  );
  const requests = (requestResult.data ?? []).map((request) =>
    notice(
      `scout-request:${request.id}`,
      "izin",
      "Permohonan pemantauan bakat",
      `${request.purpose} menunggu tanggapan wali.`,
      request.created_at,
      "/parent/consent",
    ),
  );
  return [...invoices, ...requests];
}

async function getClubAdminNotifications(userId: string) {
  const { data: memberships, error: membershipsError } = await supabase
    .from("club_members")
    .select("club_id, role")
    .eq("user_id", userId)
    .in("role", ["admin", "owner", "staff"]);
  if (membershipsError) throw membershipsError;
  const clubIds = [...new Set((memberships ?? []).map((membership) => membership.club_id))];
  if (!clubIds.length) return [];

  const invoiceResult = await supabase
    .from("invoices")
    .select("id, club_id, created_at")
    .in("club_id", clubIds)
    .eq("status", "pending")
    .limit(500);
  if (invoiceResult.error) throw invoiceResult.error;
  const notices: Notice[] = [];
  const invoicesByClub = new Map<string, typeof invoiceResult.data>();
  for (const invoice of invoiceResult.data ?? []) {
    invoicesByClub.set(invoice.club_id, [...(invoicesByClub.get(invoice.club_id) ?? []), invoice]);
  }
  for (const [clubId, invoices] of invoicesByClub) {
    const createdAt = invoices[0]?.created_at;
    if (createdAt)
      notices.push(
        notice(
          `club-invoices:${clubId}:${invoices
            .map((invoice) => invoice.id)
            .sort()
            .join(":")}`,
          "tagihan",
          `${invoices.length} tagihan belum lunas`,
          "Periksa status pembayaran iuran pemain di klub Anda.",
          createdAt,
          "/ssb/finance",
        ),
      );
  }

  if (memberships?.some((membership) => membership.role === "admin")) {
    const { data: claims, error } = await supabase.rpc("get_pending_parent_link_claims");
    if (error) throw error;
    if (claims?.length)
      notices.push(
        notice(
          `parent-link-claims:${claims
            .map((claim) => claim.claim_id)
            .sort()
            .join(":")}`,
          "izin",
          `${claims.length} permohonan tautan wali menunggu verifikasi`,
          "Tinjau permohonan wali pada roster pemain klub.",
          claims[0]?.created_at ?? new Date().toISOString(),
          "/ssb/roster",
        ),
      );
  }
  return notices;
}

async function getCoachNotifications(userId: string) {
  const { data: memberships, error: membershipError } = await supabase
    .from("club_members")
    .select("club_id, role, club:clubs(name)")
    .eq("user_id", userId)
    .in("role", ["coach", "admin", "owner", "staff"]);
  if (membershipError) throw membershipError;
  const clubIds = [...new Set((memberships ?? []).map((membership) => membership.club_id))];
  const clubNames = [
    ...new Set(
      (memberships ?? []).flatMap((membership) =>
        membership.club?.name ? [membership.club.name] : [],
      ),
    ),
  ];
  if (!clubIds.length) return [];

  const { start, end } = dayBounds();
  const [sessionsResult, playersResult] = await Promise.all([
    supabase
      .from("training_sessions")
      .select("id, title, starts_at, team")
      .in("club_id", clubIds)
      .gte("starts_at", start)
      .lt("starts_at", end)
      .order("starts_at")
      .limit(20),
    supabase.from("players").select("id").in("club_id", clubIds),
  ]);
  if (sessionsResult.error) throw sessionsResult.error;
  if (playersResult.error) throw playersResult.error;

  const notices = (sessionsResult.data ?? []).map((session) =>
    notice(
      `training-session:${session.id}`,
      "jadwal",
      `Sesi latihan hari ini · ${session.team}`,
      `${session.title} · ${new Date(session.starts_at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}.`,
      session.starts_at,
      "/schedule",
    ),
  );

  const [homeResults, awayResults] = clubNames.length
    ? await Promise.all([
        supabase.from("matches").select("id").eq("status", "completed").in("home_team", clubNames),
        supabase.from("matches").select("id").eq("status", "completed").in("away_team", clubNames),
      ])
    : [
        { data: [], error: null },
        { data: [], error: null },
      ];
  if (homeResults.error) throw homeResults.error;
  if (awayResults.error) throw awayResults.error;
  const matchIds = [
    ...new Set([...(homeResults.data ?? []), ...(awayResults.data ?? [])].map((match) => match.id)),
  ];
  const playerIds = (playersResult.data ?? []).map((player) => player.id);
  if (!matchIds.length || !playerIds.length) return notices;

  const [lineupsResult, evaluationsResult] = await Promise.all([
    supabase
      .from("match_lineups")
      .select("match_id, player_id")
      .in("match_id", matchIds)
      .in("player_id", playerIds),
    supabase
      .from("match_evaluations")
      .select("match_id, player_id")
      .in("match_id", matchIds)
      .in("player_id", playerIds),
  ]);
  if (lineupsResult.error) throw lineupsResult.error;
  if (evaluationsResult.error) throw evaluationsResult.error;
  const evaluated = new Set(
    (evaluationsResult.data ?? []).map((item) => `${item.match_id}:${item.player_id}`),
  );
  const pendingEvaluations = (lineupsResult.data ?? []).filter(
    (item) => !evaluated.has(`${item.match_id}:${item.player_id}`),
  );
  if (pendingEvaluations.length)
    notices.push(
      notice(
        `coach-evaluations:${userId}:${pendingEvaluations
          .map((item) => `${item.match_id}:${item.player_id}`)
          .sort()
          .join(":")}`,
        "laporan",
        `${pendingEvaluations.length} evaluasi laga belum diisi`,
        "Lengkapi evaluasi pemain dari pertandingan yang telah selesai.",
        new Date().toISOString(),
        "/coach/assessment",
      ),
    );
  return notices;
}

async function getRefereeNotifications(userId: string) {
  const { data, error } = await supabase
    .from("matches")
    .select("id, tournament_name, category, home_team, away_team, kickoff_at, referee_confirmed_at")
    .eq("referee_id", userId)
    .eq("status", "scheduled")
    .order("kickoff_at")
    .limit(50);
  if (error) throw error;
  return (data ?? [])
    .filter((match) => !match.referee_confirmed_at)
    .map((match) =>
      notice(
        `referee-assignment:${match.id}`,
        "turnamen",
        "Konfirmasi penugasan pertandingan",
        `${match.category} · ${match.home_team} vs ${match.away_team} · ${new Date(match.kickoff_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}.`,
        match.kickoff_at,
        "/referee",
      ),
    );
}

async function getOrganizerNotifications(userId: string, association: boolean) {
  const { data: roles, error: roleError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);
  if (roleError) throw roleError;
  const hasAdminRole = roles?.some((item) => item.role === "admin") ?? false;
  const hasOrganizerRole = roles?.some((item) => item.role === "organizer") ?? false;
  if (association && !hasAdminRole) return [];
  if (!association && !hasAdminRole && !hasOrganizerRole) return [];

  const [registrationResult, ktaResult] = await Promise.all([
    supabase
      .from("tournament_registrations")
      .select("id, created_at")
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(100),
    association
      ? supabase
          .from("coach_apssi_profiles")
          .select("id, updated_at")
          .eq("registration_status", "pending")
          .order("updated_at", { ascending: false })
          .limit(100)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (registrationResult.error) throw registrationResult.error;
  if (ktaResult.error) throw ktaResult.error;
  const notices: Notice[] = [];
  if (registrationResult.data?.length)
    notices.push(
      notice(
        `tournament-registrations:${registrationResult.data
          .map((registration) => registration.id)
          .sort()
          .join(":")}`,
        "turnamen",
        `${registrationResult.data.length} pendaftaran turnamen menunggu verifikasi`,
        "Tinjau kelengkapan pendaftaran kompetisi.",
        registrationResult.data[0]?.created_at ?? new Date().toISOString(),
        "/organizer",
      ),
    );
  if (ktaResult.data?.length)
    notices.push(
      notice(
        `coach-kta-pending:${ktaResult.data
          .map((profile) => profile.id)
          .sort()
          .join(":")}`,
        "sistem",
        `${ktaResult.data.length} pengajuan KTA pelatih menunggu verifikasi`,
        "Periksa pengajuan pada portal asosiasi.",
        ktaResult.data[0]?.updated_at ?? new Date().toISOString(),
        "/apssi",
      ),
    );
  return notices;
}

export async function fetchUserNotifications(roleId: RoleId, expectedUserId?: string) {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  const user = data.user;
  if (!user || (expectedUserId && user.id !== expectedUserId))
    return { userId: null, notices: [] as Notice[] };

  let notices: Notice[] = [];
  if (roleId === "parent" || roleId === "player")
    notices = await getPlayerNotifications(user.id, roleId);
  else if (roleId === "ssb") notices = await getClubAdminNotifications(user.id);
  else if (roleId === "coach") notices = await getCoachNotifications(user.id);
  else if (roleId === "referee") notices = await getRefereeNotifications(user.id);
  else if (roleId === "organizer") notices = await getOrganizerNotifications(user.id, false);
  else if (roleId === "association") notices = await getOrganizerNotifications(user.id, true);
  return { userId: user.id, notices };
}

export function useNotifications(roleId: RoleId) {
  const [authUserId, setAuthUserId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthUserId(session?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const notificationsQuery = useQuery({
    queryKey: ["user-notifications", authUserId, roleId],
    enabled: typeof window !== "undefined" && Boolean(authUserId),
    staleTime: 30_000,
    refetchInterval: 60_000,
    queryFn: () => fetchUserNotifications(roleId, authUserId ?? undefined),
  });
  const userId = authUserId ?? null;
  const readIds = useSyncExternalStore(
    subscribe,
    () => getReadIds(userId),
    () => EMPTY_READ_IDS,
  );
  const notices = notificationsQuery.data?.notices ?? [];
  return {
    userId,
    notices: notices.map((item) => ({ ...item, unread: !readIds.has(item.id) })),
    isLoading: authUserId === undefined || (Boolean(authUserId) && notificationsQuery.isPending),
    isError: Boolean(authUserId) && notificationsQuery.isError,
  };
}

export const unreadCount = (notices: Notice[]) => notices.filter((item) => item.unread).length;

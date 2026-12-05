import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import {
  IdCard,
  CalendarDays,
  Trophy,
  Home,
  Wallet,
  Shield,
  LineChart,
  ClipboardCheck,
  LayoutDashboard,
  Flag,
  FileText,
  Settings2,
  Search,
  Landmark,
  Users,
  ShieldCheck,
  Shirt,
  BadgeCheck,
  Star,
  BookOpen,
  MessageSquare,
  Network,
  BarChart3,
  ScanLine,
  type LucideIcon,
} from "lucide-react";

export type AppPath =
  | "/"
  | "/player"
  | "/parent"
  | "/payments"
  | "/schedule"
  | "/opportunities"
  | "/ssb"
  | "/ssb/finance"
  | "/coach"
  | "/coach/assessment"
  | "/referee"
  | "/referee/report"
  | "/scout"
  | "/organizer"
  | "/association"
  | "/apssi"
  | "/tournament"
  | "/ssb/jobs"
  | "/parent/consent"
  | "/ssb/roster"
  | "/ssb/training"
  | "/ssb/attendance"
  | "/ssb/tournaments"
  | "/coach/teams"
  | "/coach/match-lineup"
  | "/coach/report"
  | "/coach/knowledge"
  | "/coach/community"
  | "/referee/profile"
  | "/organizer/draw"
  | "/organizer/checkin"
  | "/organizer/results"
  | "/scout/watchlist"
  | "/association/verification"
  | "/notifications"
  | "/account";

export type RoleId =
  | "player"
  | "parent"
  | "ssb"
  | "coach"
  | "referee"
  | "organizer"
  | "scout"
  | "apssi_officer"
  | "association";

export type NavTab = {
  to: AppPath;
  label: string;
  icon: LucideIcon;
  search?: { section: "chapters" | "kta" | "coaches" | "discipline" | "officials" };
};

export type Role = {
  id: RoleId;
  label: string;
  person: string;
  initials: string;
  icon: LucideIcon;
  desc: string;
  product: string;
  /** Routes that belong only to this role; visiting one switches the active role. */
  owns: AppPath[];
  tabs: NavTab[];
};

export const roles: Role[] = [
  {
    id: "parent",
    label: "Orang Tua",
    person: "Sari Wulandari",
    initials: "SW",
    icon: Users,
    desc: "Jadwal, tagihan, dan izin data anak.",
    product: "Keluarga",
    owns: ["/parent", "/payments", "/parent/consent"],
    tabs: [
      { to: "/parent", label: "Beranda", icon: Home },
      { to: "/schedule", label: "Jadwal", icon: CalendarDays },
      { to: "/payments", label: "Tagihan", icon: Wallet },
      { to: "/parent/consent", label: "Izin", icon: ShieldCheck },
      { to: "/player", label: "Passport", icon: IdCard },
    ],
  },
  {
    id: "player",
    label: "Pemain",
    person: "Rizky Pratama",
    initials: "RP",
    icon: IdCard,
    desc: "Football Passport, riwayat & perkembangan.",
    product: "Football ID",
    owns: ["/player"],
    tabs: [
      { to: "/player", label: "Passport", icon: IdCard },
      { to: "/schedule", label: "Jadwal", icon: CalendarDays },
      { to: "/tournament", label: "Turnamen", icon: Trophy },
    ],
  },
  {
    id: "ssb",
    label: "Admin SSB",
    person: "SSB Garuda Muda",
    initials: "GM",
    icon: Shield,
    desc: "Roster, absensi, dan keuangan klub.",
    product: "Football OS",
    owns: [
      "/ssb",
      "/ssb/finance",
      "/ssb/roster",
      "/ssb/training",
      "/ssb/attendance",
      "/ssb/tournaments",
    ],
    tabs: [
      { to: "/ssb", label: "Dashboard", icon: LayoutDashboard },
      { to: "/ssb/roster", label: "Roster", icon: Users },
      { to: "/ssb/training", label: "Latihan", icon: CalendarDays },
      { to: "/ssb/attendance", label: "Absen QR", icon: ScanLine },
      { to: "/ssb/tournaments", label: "Turnamen", icon: Trophy },
      { to: "/ssb/finance", label: "Keuangan", icon: LineChart },
    ],
  },
  {
    id: "coach",
    label: "Pelatih",
    person: "Coach Andi",
    initials: "CA",
    icon: ClipboardCheck,
    desc: "Sesi latihan, absensi, dan penilaian.",
    product: "Coach",
    owns: ["/coach", "/coach/assessment", "/coach/teams", "/coach/match-lineup", "/coach/report", "/coach/knowledge", "/coach/community"],
    tabs: [
      { to: "/coach", label: "Dashboard", icon: LayoutDashboard },
      { to: "/coach/match-lineup", label: "Line-up & Laga", icon: Shirt },
      { to: "/coach/assessment", label: "Penilaian", icon: ClipboardCheck },
      { to: "/coach/report", label: "Laporan", icon: FileText },
      { to: "/coach/knowledge", label: "Knowledge Hub", icon: BookOpen },
      { to: "/coach/community", label: "Komunitas", icon: MessageSquare },
      { to: "/schedule", label: "Jadwal", icon: CalendarDays },
    ],
  },
  {
    id: "referee",
    label: "Wasit",
    person: "Ahmad Syarif",
    initials: "AS",
    icon: Flag,
    desc: "Penugasan dan laporan pertandingan.",
    product: "Referee",
    owns: ["/referee", "/referee/report", "/referee/profile"],
    tabs: [
      { to: "/referee", label: "Penugasan", icon: Flag },
      { to: "/schedule", label: "Jadwal", icon: CalendarDays },
      { to: "/referee/profile", label: "Profil", icon: BadgeCheck },
    ],
  },
  {
    id: "organizer",
    label: "Penyelenggara",
    person: "Panitia MYC 2027",
    initials: "MY",
    icon: Trophy,
    desc: "Pendaftaran, drawing, wasit & hasil.",
    product: "Competition",
    owns: ["/organizer", "/organizer/checkin", "/organizer/draw", "/organizer/results"],
    tabs: [
      { to: "/organizer", label: "Kelola", icon: Settings2 },
      { to: "/organizer/checkin", label: "Check-in", icon: ScanLine },
      { to: "/organizer/draw", label: "Drawing", icon: Network },
      { to: "/organizer/results", label: "Hasil", icon: BarChart3 },
      { to: "/tournament", label: "Klasemen", icon: Trophy },
    ],
  },
  {
    id: "scout",
    label: "Scout",
    person: "Hendra · Akademi XYZ",
    initials: "HX",
    icon: Search,
    desc: "Cari pemain yang telah diizinkan wali.",
    product: "Football Network",
    owns: ["/scout", "/scout/watchlist"],
    tabs: [
      { to: "/scout", label: "Talent Pool", icon: Users },
      { to: "/scout/watchlist", label: "Watchlist", icon: Star },
      { to: "/tournament", label: "Turnamen", icon: Trophy },
    ],
  },
  {
    id: "apssi_officer",
    label: "Pengurus APSSI",
    person: "Pengurus Wilayah APSSI",
    initials: "AP",
    icon: Network,
    desc: "Tata kelola kepengurusan, verifikasi KTA wilayah & direktori pelatih.",
    product: "Organisasi APSSI",
    owns: ["/apssi"],
    tabs: [
      { to: "/apssi", search: { section: "chapters" }, label: "Beranda Organisasi", icon: Home },
      { to: "/apssi", search: { section: "kta" }, label: "Verifikasi Wilayah", icon: ShieldCheck },
      { to: "/apssi", search: { section: "coaches" }, label: "Direktori Pelatih", icon: Users },
      { to: "/apssi", search: { section: "discipline" }, label: "Komdis Wilayah", icon: Shield },
    ],
  },
  {
    id: "association",
    label: "Asosiasi Sepak Bola",
    person: "Asosiasi PSSI",
    initials: "PS",
    icon: Landmark,
    desc: "Verifikasi legalitas klub dan regulasi kompetisi.",
    product: "Regulator PSSI",
    owns: ["/association", "/association/verification"],
    tabs: [
      { to: "/association/verification", label: "Verifikasi Legalitas Klub", icon: BadgeCheck },
      { to: "/association", label: "Regulasi Kompetisi & Wasit", icon: Landmark },
    ],
  },
];

export const roleById = (id: RoleId) => {
  const role = roles.find((r) => r.id === id) ?? roles[0];
  if (!role) throw new Error("No roles are configured");
  return role;
};

const matches = (pathname: string, to: string) =>
  to === "/" ? pathname === "/" : pathname === to || pathname.startsWith(`${to}/`);

/** The tab whose path is the longest match for the current pathname. */
export function activeTab(tabs: NavTab[], pathname: string, section?: string) {
  const matching = tabs.filter((tab) => matches(pathname, tab.to));
  const sectionTabs = matching.filter((tab) => tab.search?.section);
  if (sectionTabs.length) {
    return sectionTabs.find((tab) => tab.search?.section === section) ?? sectionTabs[0];
  }
  return matching.sort((a, b) => b.to.length - a.to.length)[0];
}

/** Most specific role that owns this path (e.g. /ssb/finance → ssb). */
export function ownerOf(pathname: string): RoleId | undefined {
  let best: { id: RoleId; len: number } | undefined;
  for (const r of roles) {
    for (const p of r.owns) {
      if (matches(pathname, p) && (!best || p.length > best.len))
        best = { id: r.id, len: p.length };
    }
  }
  return best?.id;
}

/** Role to use after a navigation: keep the current role if it has a tab for the path. */
export function resolveRole(current: RoleId, pathname: string, section?: string): RoleId {
  if (activeTab(roleById(current).tabs, pathname, section)) return current;
  return ownerOf(pathname) ?? current;
}

const STORAGE_KEY = "bolaid.role";
const DEFAULT_ROLE: RoleId = "parent";

type Ctx = { role: Role; setRole: (id: RoleId) => void };
const RoleContext = createContext<Ctx | null>(null);

export function RoleProvider({ children }: { children: ReactNode }) {
  const location = useRouterState({ select: (s) => s.location });
  const pathname = location.pathname;
  const section = typeof location.search["section"] === "string" ? location.search["section"] : undefined;
  // Derived from the URL only, so server and client render the same first frame.
  const [roleId, setRoleId] = useState<RoleId>(() => ownerOf(pathname) ?? DEFAULT_ROLE);

  // After hydration, restore the last chosen role on shared pages (Jadwal, Turnamen…).
  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY) as RoleId | null;
    if (saved && roles.some((r) => r.id === saved))
      setRoleId((cur) => resolveRole(saved, pathname, section) ?? cur);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setRoleId((cur) => resolveRole(cur, pathname, section));
  }, [pathname, section]);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, roleId);
  }, [roleId]);

  return (
    <RoleContext.Provider value={{ role: roleById(roleId), setRole: setRoleId }}>
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  const ctx = useContext(RoleContext);
  if (!ctx) throw new Error("useRole must be used inside RoleProvider");
  return ctx;
}

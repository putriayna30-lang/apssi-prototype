import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useUserRoles } from "@/lib/user-roles";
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
  shortLabel?: string;
  mobilePriority?: "primary" | "secondary";
  isCenterAction?: boolean;
  description?: string;
  icon: LucideIcon;
  search?: {
    section:
      | "chapters"
      | "kta"
      | "coaches"
      | "discipline"
      | "officials"
      | "letters"
      | "events"
      | "intelligence";
  };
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
      {
        to: "/parent",
        label: "Beranda",
        shortLabel: "Beranda",
        icon: Home,
        description: "Ringkasan keluarga",
      },
      {
        to: "/schedule",
        label: "Jadwal",
        shortLabel: "Jadwal",
        icon: CalendarDays,
        description: "Jadwal anak dan klub",
      },
      {
        to: "/payments",
        label: "Tagihan",
        shortLabel: "Tagihan",
        icon: Wallet,
        description: "Tagihan dan pembayaran",
      },
      {
        to: "/parent/consent",
        label: "Izin",
        shortLabel: "Izin",
        icon: ShieldCheck,
        description: "Persetujuan data pemain",
      },
      {
        to: "/player",
        label: "Passport",
        shortLabel: "Passport",
        icon: IdCard,
        description: "Football Passport anak",
      },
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
      {
        to: "/player",
        label: "Passport",
        shortLabel: "Passport",
        icon: IdCard,
        description: "Football Passport pemain",
      },
      {
        to: "/schedule",
        label: "Jadwal",
        shortLabel: "Jadwal",
        icon: CalendarDays,
        description: "Jadwal latihan dan laga",
      },
      {
        to: "/tournament",
        label: "Turnamen",
        shortLabel: "Turnamen",
        icon: Trophy,
        description: "Jadwal dan klasemen",
      },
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
      {
        to: "/ssb",
        label: "Beranda",
        shortLabel: "Beranda",
        icon: LayoutDashboard,
        mobilePriority: "primary",
        description: "Ringkasan aktivitas klub",
      },
      {
        to: "/ssb/roster",
        label: "Roster",
        shortLabel: "Roster",
        icon: Users,
        mobilePriority: "primary",
        description: "Kelola pemain SSB",
      },
      {
        to: "/ssb/attendance",
        label: "Absen QR",
        shortLabel: "Absen",
        icon: ScanLine,
        mobilePriority: "primary",
        isCenterAction: true,
        description: "Presensi QR sesi latihan",
      },
      {
        to: "/ssb/training",
        label: "Latihan",
        shortLabel: "Latihan",
        icon: CalendarDays,
        mobilePriority: "primary",
        description: "Jadwal dan rencana latihan",
      },
      {
        to: "/ssb/tournaments",
        label: "Turnamen",
        shortLabel: "Turnamen",
        icon: Trophy,
        mobilePriority: "secondary",
        description: "Kompetisi dan kategori usia",
      },
      {
        to: "/ssb/finance",
        label: "Keuangan",
        shortLabel: "Keuangan",
        icon: LineChart,
        mobilePriority: "secondary",
        description: "Tagihan dan keuangan klub",
      },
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
    owns: [
      "/coach",
      "/coach/assessment",
      "/coach/teams",
      "/coach/match-lineup",
      "/coach/report",
      "/coach/knowledge",
      "/coach/community",
    ],
    tabs: [
      {
        to: "/coach",
        label: "Dashboard",
        shortLabel: "Beranda",
        icon: LayoutDashboard,
        mobilePriority: "primary",
        description: "Agenda dan ringkasan pelatih",
      },
      {
        to: "/coach/match-lineup",
        label: "Line-up & Laga",
        shortLabel: "Laga",
        icon: Shirt,
        mobilePriority: "primary",
        description: "Susun line-up dan laga",
      },
      {
        to: "/coach/assessment",
        label: "Penilaian",
        shortLabel: "Nilai",
        icon: ClipboardCheck,
        mobilePriority: "primary",
        description: "Evaluasi perkembangan pemain",
      },
      {
        to: "/coach/report",
        label: "Laporan",
        shortLabel: "Laporan",
        icon: FileText,
        mobilePriority: "secondary",
        description: "Laporan evaluasi pelatih",
      },
      {
        to: "/coach/knowledge",
        label: "Knowledge Hub",
        shortLabel: "Materi",
        icon: BookOpen,
        mobilePriority: "primary",
        description: "Rencana sesi dan materi latihan",
      },
      {
        to: "/coach/community",
        label: "Komunitas",
        shortLabel: "Komunitas",
        icon: MessageSquare,
        mobilePriority: "secondary",
        description: "Diskusi sesama pelatih",
      },
      {
        to: "/schedule",
        label: "Jadwal",
        shortLabel: "Jadwal",
        icon: CalendarDays,
        mobilePriority: "secondary",
        description: "Agenda klub dan pertandingan",
      },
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
      {
        to: "/referee",
        label: "Penugasan",
        shortLabel: "Tugas",
        icon: Flag,
        description: "Penugasan pertandingan",
      },
      {
        to: "/schedule",
        label: "Jadwal",
        shortLabel: "Jadwal",
        icon: CalendarDays,
        description: "Jadwal wasit",
      },
      {
        to: "/referee/profile",
        label: "Profil",
        shortLabel: "Profil",
        icon: BadgeCheck,
        description: "Profil dan lisensi wasit",
      },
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
      {
        to: "/organizer",
        label: "Kelola",
        shortLabel: "Kelola",
        icon: Settings2,
        mobilePriority: "primary",
        description: "Operasional turnamen",
      },
      {
        to: "/organizer/draw",
        label: "Drawing",
        shortLabel: "Bagan",
        icon: Network,
        mobilePriority: "primary",
        description: "Drawing dan pembagian grup",
      },
      {
        to: "/organizer/checkin",
        label: "Check-in",
        shortLabel: "Check-in",
        icon: ScanLine,
        mobilePriority: "primary",
        isCenterAction: true,
        description: "Check-in peserta",
      },
      {
        to: "/organizer/results",
        label: "Hasil",
        shortLabel: "Hasil",
        icon: BarChart3,
        mobilePriority: "primary",
        description: "Input dan hasil pertandingan",
      },
      {
        to: "/tournament",
        label: "Klasemen",
        shortLabel: "Klasemen",
        icon: Trophy,
        mobilePriority: "secondary",
        description: "Klasemen turnamen publik",
      },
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
      {
        to: "/scout",
        label: "Talent Pool",
        shortLabel: "Talent",
        icon: Users,
        description: "Pencarian pemain muda",
      },
      {
        to: "/scout/watchlist",
        label: "Watchlist",
        shortLabel: "Watchlist",
        icon: Star,
        description: "Daftar pemain favorit",
      },
      {
        to: "/tournament",
        label: "Turnamen",
        shortLabel: "Turnamen",
        icon: Trophy,
        description: "Klasemen kompetisi",
      },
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
      {
        to: "/apssi",
        search: { section: "chapters" },
        label: "Beranda Organisasi",
        shortLabel: "Organisasi",
        icon: Home,
        mobilePriority: "primary",
        description: "Struktur wilayah APSSI",
      },
      {
        to: "/apssi",
        search: { section: "kta" },
        label: "Verifikasi Wilayah",
        shortLabel: "Verifikasi",
        icon: ShieldCheck,
        mobilePriority: "primary",
        description: "Verifikasi KTA wilayah",
      },
      {
        to: "/apssi",
        search: { section: "coaches" },
        label: "Direktori Pelatih",
        shortLabel: "Pelatih",
        icon: Users,
        mobilePriority: "primary",
        description: "Direktori pelatih terdaftar",
      },
      {
        to: "/apssi",
        search: { section: "discipline" },
        label: "Komdis Wilayah",
        shortLabel: "Komdis",
        icon: Shield,
        mobilePriority: "primary",
        description: "Sanksi dan disiplin wilayah",
      },
      {
        to: "/apssi",
        search: { section: "officials" },
        label: "Susunan Pengurus",
        shortLabel: "Pengurus",
        icon: Network,
        mobilePriority: "secondary",
        description: "Susunan kepengurusan aktif",
      },
      {
        to: "/apssi",
        search: { section: "letters" },
        label: "Persuratan & SK",
        shortLabel: "Surat",
        icon: FileText,
        mobilePriority: "secondary",
        description: "Surat keputusan dan persuratan",
      },
      {
        to: "/apssi",
        search: { section: "events" },
        label: "Agenda & Event",
        shortLabel: "Agenda",
        icon: CalendarDays,
        mobilePriority: "secondary",
        description: "Agenda, presensi, dan event",
      },
      {
        to: "/apssi",
        search: { section: "intelligence" },
        label: "Football Intelligence",
        shortLabel: "Intelijen",
        icon: BarChart3,
        mobilePriority: "secondary",
        description: "Statistik ekosistem pelatih",
      },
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
      {
        to: "/association/verification",
        label: "Verifikasi Legalitas Klub",
        shortLabel: "Legalitas",
        icon: BadgeCheck,
        mobilePriority: "primary",
        description: "Verifikasi SSB dan lisensi",
      },
      {
        to: "/association",
        label: "Regulasi Kompetisi & Wasit",
        shortLabel: "Regulasi",
        icon: Landmark,
        mobilePriority: "primary",
        description: "Regulasi kompetisi dan wasit",
      },
    ],
  },
];

export function getMobileTabs(role: Role): {
  left: NavTab[];
  center?: NavTab;
  right: NavTab[];
  secondary: NavTab[];
  showMore: boolean;
  isElevated: boolean;
} {
  const prioritized = role.tabs.filter((tab) => tab.mobilePriority === "primary");
  const secondary = role.tabs.filter((tab) => tab.mobilePriority === "secondary");
  const center = prioritized.find((tab) => tab.isCenterAction);

  if (center) {
    const operational = prioritized.filter((tab) => tab !== center);
    const visible = operational.slice(0, 3);
    return {
      left: visible.slice(0, 2),
      center,
      right: visible.slice(2),
      secondary: [...secondary, ...operational.slice(3)],
      showMore: true,
      isElevated: true,
    };
  }

  if (!prioritized.length && !secondary.length) {
    if (role.tabs.length <= 4) {
      return {
        left: role.tabs.slice(0, 2),
        right: role.tabs.slice(2),
        secondary: [],
        showMore: false,
        isElevated: false,
      };
    }
    const visible = role.tabs.slice(0, 4);
    return {
      left: visible.slice(0, 2),
      right: visible.slice(2),
      secondary: role.tabs.slice(4),
      showMore: true,
      isElevated: false,
    };
  }

  const visible = prioritized.slice(0, 4);
  const overflow = prioritized.slice(4);
  return {
    left: visible.slice(0, 2),
    right: visible.slice(2),
    secondary: [...secondary, ...overflow],
    showMore: secondary.length + overflow.length > 0,
    isElevated: false,
  };
}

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
export function resolveRole(
  current: RoleId,
  pathname: string,
  section?: string,
  verifiedRoles: RoleId[] = [],
): RoleId {
  if (activeTab(roleById(current).tabs, pathname, section)) return current;
  const owner = ownerOf(pathname);
  return owner && verifiedRoles.includes(owner) ? owner : current;
}

const STORAGE_KEY = "bolaid.role";
const DEFAULT_ROLE: RoleId = "parent";

type Ctx = { role: Role };
const RoleContext = createContext<Ctx | null>(null);

export function RoleProvider({ children }: { children: ReactNode }) {
  const location = useRouterState({ select: (s) => s.location });
  const { roles: verifiedRoles, isLoading, primaryRole } = useUserRoles();
  const pathname = location.pathname;
  const section =
    typeof location.search["section"] === "string" ? location.search["section"] : undefined;
  const [roleId, setRoleId] = useState<RoleId>(DEFAULT_ROLE);

  useEffect(() => {
    if (isLoading) return;
    const saved = window.localStorage.getItem(STORAGE_KEY);
    const savedRole = saved && roles.some((role) => role.id === saved) ? (saved as RoleId) : null;
    setRoleId((current) => {
      const currentRole = verifiedRoles.includes(current)
        ? current
        : primaryRole && verifiedRoles.includes(primaryRole)
          ? primaryRole
          : savedRole && verifiedRoles.includes(savedRole)
            ? savedRole
            : verifiedRoles[0] ?? DEFAULT_ROLE;
      return resolveRole(currentRole, pathname, section, verifiedRoles);
    });
  }, [isLoading, pathname, primaryRole, section, verifiedRoles]);

  useEffect(() => {
    if (verifiedRoles.includes(roleId)) window.localStorage.setItem(STORAGE_KEY, roleId);
  }, [roleId, verifiedRoles]);

  return <RoleContext.Provider value={{ role: roleById(roleId) }}>{children}</RoleContext.Provider>;
}

export function useRole() {
  const ctx = useContext(RoleContext);
  if (!ctx) throw new Error("useRole must be used inside RoleProvider");
  return ctx;
}

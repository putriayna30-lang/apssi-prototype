import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Bell, LogOut, MoreHorizontal, UserCircle } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Drawer as UiDrawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import apssiLogo from "@/assets/logo-apssi.png";
import pssiLogo from "@/assets/logo-pssi.png";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { WorkspaceSwitcher } from "@/components/workspace-switcher";
import { RoleGuard } from "@/components/role-guard";
import {
  activeTab,
  getMobileTabs,
  RoleProvider,
  useRole,
  type NavTab,
  type Role,
  type RoleId,
} from "@/lib/roles";
import { unreadCount, useNotifications } from "@/lib/notifications";

export function Logo({ className, onDark }: { className?: string; onDark?: boolean }) {
  return (
    <Link
      to="/"
      className={cn("flex min-w-0 items-center gap-2.5", className)}
      aria-label="APSSI BolaID beranda"
    >
      <span className="flex shrink-0 items-center gap-1.5">
        <img
          src={pssiLogo}
          alt="PSSI"
          className={cn("h-8 w-[58px] object-contain", onDark && "rounded-sm bg-white")}
        />
        <img src={apssiLogo} alt="APSSI" className="h-9 w-9 object-contain" />
      </span>
      <span
        className={cn(
          "font-display text-base font-extrabold leading-tight",
          onDark ? "text-sidebar-foreground" : "text-foreground",
        )}
      >
        APSSI <span className={onDark ? "text-signal" : "text-primary"}>BolaID</span>
      </span>
    </Link>
  );
}

function LandingNavbar() {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let active = true;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setSignedIn(Boolean(session));
    });
    void supabase.auth.getSession().then(({ data: sessionData }) => {
      if (active) setSignedIn(Boolean(sessionData.session));
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="flex min-w-0 items-center gap-2.5"
          aria-label="APSSI BolaID beranda"
        >
          <span className="flex shrink-0 items-center gap-1.5">
            <img src={pssiLogo} alt="PSSI" className="h-8 w-[58px] object-contain" />
            <img src={apssiLogo} alt="APSSI" className="h-9 w-9 object-contain" />
          </span>
          <span className="min-w-0">
            <span className="block whitespace-nowrap font-display text-sm font-extrabold leading-tight sm:text-base">
              APSSI BolaID
            </span>
            <span className="hidden text-[10px] font-semibold tracking-[0.04em] text-muted-foreground sm:block">
              Official Grassroots Football Platform
            </span>
          </span>
        </Link>

        <nav
          className="hidden items-center gap-5 text-sm font-semibold text-muted-foreground lg:flex"
          aria-label="Navigasi publik"
        >
          <a className="transition-colors hover:text-foreground" href="#ekosistem">
            Ekosistem
          </a>
          <a className="transition-colors hover:text-foreground" href="#pelatih-kta">
            Pelatih & KTA
          </a>
          <a className="transition-colors hover:text-foreground" href="#turnamen">
            Turnamen
          </a>
          <a className="transition-colors hover:text-foreground" href="#verifikasi">
            Verifikasi
          </a>
          <Link className="transition-colors hover:text-foreground" to="/schedule">
            Jadwal
          </Link>
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            to="/verify/kta"
            className="hidden rounded-md border border-primary px-3 py-2 text-xs font-bold text-primary transition-colors hover:bg-secondary sm:inline-flex"
          >
            Cek KTA
          </Link>
          {signedIn ? (
            <Link
              to="/account"
              className="rounded-md bg-primary px-3 py-2 text-xs font-bold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Buka Portal
            </Link>
          ) : (
            <Link
              to="/auth"
              search={{ redirect: undefined, mode: undefined, recovery: false }}
              className="rounded-md bg-primary px-3 py-2 text-xs font-bold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Masuk / Daftar
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

function MobileMoreDrawer({
  role,
  secondaryTabs,
  active,
  unread,
}: {
  role: Role;
  secondaryTabs: NavTab[];
  active: boolean;
  unread: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <UiDrawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <button
          type="button"
          aria-label="Buka menu lainnya"
          aria-expanded={open}
          className={cn(
            "flex min-h-[48px] w-full flex-col items-center justify-center px-1 py-1.5 text-[10px] font-medium tracking-tight active:scale-95 transition-transform",
            active ? "text-foreground" : "text-muted-foreground",
          )}
        >
          <span
            className={cn(
              "relative flex h-8 w-12 items-center justify-center rounded-full",
              active && "bg-signal text-signal-foreground",
            )}
          >
            <MoreHorizontal className="h-5 w-5" strokeWidth={active ? 2.4 : 2} />
            {unread > 0 && (
              <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-destructive" />
            )}
          </span>
          <span className="line-clamp-1 w-full truncate text-center">Lainnya</span>
        </button>
      </DrawerTrigger>
      <DrawerContent className="safe-bottom px-4 pb-4">
        <DrawerHeader className="px-0 pb-3 text-left">
          <DrawerTitle>Menu Lainnya</DrawerTitle>
          <DrawerDescription>
            Peran aktif: <span className="font-semibold text-foreground">{role.label}</span>
          </DrawerDescription>
          <WorkspaceSwitcher className="mt-3" />
        </DrawerHeader>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {secondaryTabs.map((tab) => {
            const Icon = tab.icon;
            const linkProps = tab.search
              ? { to: "/apssi" as const, search: tab.search }
              : { to: tab.to };
            return (
              <Link
                key={`${tab.to}:${tab.search?.section ?? tab.label}`}
                {...linkProps}
                onClick={() => setOpen(false)}
                className="flex min-h-[88px] flex-col justify-between rounded-xl border bg-card p-3 text-left transition-colors active:scale-[0.98] active:bg-muted"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary text-primary">
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span className="mt-2 min-w-0">
                  <span className="block line-clamp-1 text-sm font-bold">
                    {tab.shortLabel ?? tab.label}
                  </span>
                  {tab.description && (
                    <span className="mt-0.5 block line-clamp-1 text-[10px] text-muted-foreground">
                      {tab.description}
                    </span>
                  )}
                </span>
              </Link>
            );
          })}

          <Link
            to="/account"
            onClick={() => setOpen(false)}
            className="flex min-h-[88px] flex-col justify-between rounded-xl border bg-card p-3 text-left transition-colors active:scale-[0.98] active:bg-muted"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary text-primary">
              <UserCircle className="h-[18px] w-[18px]" />
            </span>
            <span className="mt-2">
              <span className="block text-sm font-bold">Profil & Akun</span>
              <span className="mt-0.5 block text-[10px] text-muted-foreground">
                Status dan pengaturan akun
              </span>
            </span>
          </Link>
        </div>

      </DrawerContent>
    </UiDrawer>
  );
}

const dashboardPrefixes = [
  "/ssb",
  "/coach",
  "/parent",
  "/player",
  "/organizer",
  "/referee",
  "/apssi",
  "/association",
  "/scout",
  "/payments",
  "/opportunities",
];

const protectedRolePrefixes: { prefix: string; role: RoleId }[] = [
  { prefix: "/parent", role: "parent" },
  { prefix: "/coach", role: "coach" },
  { prefix: "/ssb", role: "ssb" },
  { prefix: "/organizer", role: "organizer" },
];

function protectedRoleForPath(pathname: string): RoleId | undefined {
  return protectedRolePrefixes.find(
    ({ prefix }) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )?.role;
}

const publicPrefixes = ["/auth", "/auth_/callback", "/tournament", "/match"];

function matchesRoute(pathname: string, route: string) {
  return pathname === route || pathname.startsWith(`${route}/`);
}

export function isPublicRoute(pathname: string) {
  return (
    pathname === "/" ||
    pathname === "/verify/kta" ||
    pathname === "/schedule" ||
    publicPrefixes.some((route) => matchesRoute(pathname, route))
  );
}

export function isDashboardRoute(pathname: string) {
  return dashboardPrefixes.some((route) => matchesRoute(pathname, route));
}

function isUtilityRoute(pathname: string) {
  return pathname === "/account" || pathname === "/notifications";
}

function UtilityNavbar() {
  return (
    <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Logo />
        <nav className="flex items-center gap-4 text-sm font-semibold text-muted-foreground">
          <Link className="transition-colors hover:text-foreground" to="/">
            Beranda
          </Link>
          <Link className="transition-colors hover:text-foreground" to="/schedule">
            Jadwal
          </Link>
        </nav>
      </div>
    </header>
  );
}

function ShellInner({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  if (isPublicRoute(pathname)) {
    return (
      <div className="min-h-screen w-full">
        <LandingNavbar />
        <main className="w-full">{children}</main>
      </div>
    );
  }

  if (isUtilityRoute(pathname) || !isDashboardRoute(pathname)) {
    return (
      <div className="flex min-h-screen w-full flex-col">
        <UtilityNavbar />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
          {children}
        </main>
      </div>
    );
  }

  return <DashboardShell pathname={pathname}>{children}</DashboardShell>;
}

function DashboardShell({ pathname, children }: { pathname: string; children: ReactNode }) {
  const { role } = useRole();
  const requiredRole = protectedRoleForPath(pathname);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const search = useRouterState({ select: (state) => state.location.search });
  const section = typeof search["section"] === "string" ? search["section"] : undefined;
  const current = activeTab(role.tabs, pathname, section);
  const { notices } = useNotifications(role.id);
  const unread = unreadCount(notices);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[256px_1fr]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen flex-col overflow-y-auto bg-sidebar p-5 text-sidebar-foreground lg:flex">
        <Logo onDark />
        <p className="mt-2 text-xs text-sidebar-foreground/60">
          Official Grassroots Football Platform
        </p>
        <WorkspaceSwitcher className="mt-5" />

        <p className="mt-7 font-mono text-[10px] uppercase tracking-[0.18em] text-sidebar-foreground/50">
          {role.label} · {role.product}
        </p>
        <nav className="mt-2 flex flex-col gap-1" aria-label="Menu peran">
          {role.tabs.map((tab) => {
            const { to, label, icon: Icon, search: targetSearch } = tab;
            const linkProps = targetSearch
              ? { to: "/apssi" as const, search: targetSearch }
              : { to };
            return (
              <Link
                key={`${to}:${targetSearch?.section ?? label}`}
                {...linkProps}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors",
                  current === tab
                    ? "bg-sidebar-primary text-sidebar-primary-foreground"
                    : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                )}
              >
                <Icon className="h-[18px] w-[18px]" strokeWidth={2.2} />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto flex flex-col gap-2 border-t border-sidebar-border pt-6">
          <div className="flex items-center gap-3 rounded-xl bg-sidebar-accent/60 px-3 py-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-signal text-signal-foreground">
              <role.icon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-sidebar-foreground">{role.label}</p>
              <p className="truncate text-[10px] text-sidebar-foreground/60">{role.product}</p>
            </div>
          </div>

          <Link
            to="/notifications"
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold transition-colors",
              pathname === "/notifications"
                ? "bg-sidebar-primary text-sidebar-primary-foreground"
                : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground",
            )}
          >
            <Bell className="h-4 w-4" />
            <span className="flex-1">Notifikasi</span>
            {unread > 0 && (
              <span className="rounded-full bg-destructive px-1.5 font-mono text-[10px] font-bold text-destructive-foreground">
                {unread}
              </span>
            )}
          </Link>
          <Link
            to="/account"
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground",
              pathname === "/account" && "bg-sidebar-primary text-sidebar-primary-foreground",
            )}
          >
            <UserCircle className="h-4 w-4" />
            <span>Akun &amp; Pengaturan</span>
          </Link>
          <button
            type="button"
            onClick={async () => {
              await queryClient.cancelQueries();
              queryClient.clear();
              await supabase.auth.signOut();
              await navigate({
                to: "/auth",
                search: { redirect: undefined, mode: undefined, recovery: false },
                replace: true,
              });
            }}
            className="flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold text-destructive/80 transition-colors hover:bg-destructive/10 hover:text-destructive"
          >
            <LogOut className="h-4 w-4" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b bg-background/85 px-4 backdrop-blur-md lg:hidden">
          <Logo />
          <div className="flex items-center gap-2">
            <div className="flex h-8 items-center gap-1.5 rounded-full border bg-muted/40 px-2.5 text-xs font-bold">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-signal text-signal-foreground">
                <role.icon className="h-3 w-3" />
              </span>
              <span>{role.label}</span>
            </div>
            <Link
              to="/notifications"
              className={cn(
                "relative flex h-9 w-9 items-center justify-center rounded-full border bg-card",
                pathname === "/notifications" && "border-primary bg-secondary",
              )}
              aria-label={unread ? `Notifikasi, ${unread} belum dibaca` : "Notifikasi"}
            >
              <Bell className="h-4 w-4" />
              {unread > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 font-mono text-[9px] font-bold text-destructive-foreground">
                  {unread}
                </span>
              )}
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 sm:px-6 lg:px-10 lg:pb-12 lg:pt-10">
          {requiredRole ? (
            <RoleGuard
              allowedRoles={[requiredRole]}
              allowClaimOnlyAccess={pathname === "/parent/consent"}
            >
              {children}
            </RoleGuard>
          ) : (
            children
          )}
        </main>

        {/* Mobile bottom tab bar */}
        {(() => {
          const {
            left: mobileLeft,
            center: mobileCenter,
            right: mobileRight,
            secondary: mobileSecondary,
            showMore,
            isElevated,
          } = getMobileTabs(role);
          const moreActive = mobileSecondary.some((tab) => current === tab);
          const mobilePrimary = [...mobileLeft, ...mobileRight];
          const totalItems = mobilePrimary.length + (showMore ? 1 : 0);

          const renderTab = (tab: NavTab, positionClass?: string) => {
            const { to, label, shortLabel, icon: Icon, search: targetSearch } = tab;
            const active = current === tab;
            const linkProps = targetSearch
              ? { to: "/apssi" as const, search: targetSearch }
              : { to };
            return (
              <li key={`${to}:${targetSearch?.section ?? label}`} className={positionClass}>
                <Link
                  {...linkProps}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-[48px] w-full flex-col items-center justify-center px-1 py-1.5 text-[10px] font-medium tracking-tight transition-transform active:scale-95",
                    active ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "relative flex h-8 w-12 items-center justify-center rounded-full transition-colors",
                      active && "bg-signal text-signal-foreground",
                    )}
                  >
                    <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.4 : 2} />
                  </span>
                  <span className="line-clamp-1 w-full truncate text-center">
                    {shortLabel ?? label}
                  </span>
                </Link>
              </li>
            );
          };

          return (
            <nav
              className="safe-bottom fixed inset-x-0 bottom-0 z-40 min-h-[56px] border-t bg-card/95 px-1 pb-[env(safe-area-inset-bottom)] pt-1.5 backdrop-blur-md lg:hidden"
              aria-label={`Navigasi ${role.label}`}
            >
              <ul
                className={cn("mx-auto grid max-w-md", isElevated ? "grid-cols-5 items-end" : "")}
                style={isElevated ? undefined : { gridTemplateColumns: `repeat(${totalItems}, minmax(0, 1fr))` }}
              >
                {isElevated ? (
                  <>
                    {mobileLeft.map((tab, index) => renderTab(tab, index === 0 ? "col-start-1" : "col-start-2"))}
                    {mobileCenter && (() => {
                      const Icon = mobileCenter.icon;
                      const active = current === mobileCenter;
                      const linkProps = mobileCenter.search
                        ? { to: "/apssi" as const, search: mobileCenter.search }
                        : { to: mobileCenter.to };
                      return (
                        <li key={`${mobileCenter.to}:${mobileCenter.label}`} className="col-start-3 row-start-1 z-10">
                          <Link
                            {...linkProps}
                            aria-label={`Aksi cepat: ${mobileCenter.label}`}
                            aria-current={active ? "page" : undefined}
                            className="relative -top-3 flex flex-col items-center justify-center text-center group"
                          >
                            <span className={cn(
                              "flex h-13 w-13 items-center justify-center rounded-full shadow-lg ring-4 ring-card transition-all active:scale-90",
                              active
                                ? "bg-primary text-primary-foreground shadow-primary/30"
                                : "bg-signal text-signal-foreground shadow-signal/30 hover:scale-105",
                            )}>
                              <Icon className="h-6 w-6" strokeWidth={2.4} />
                            </span>
                            <span className="mt-1 line-clamp-1 text-[10px] font-bold text-foreground">
                              {mobileCenter.shortLabel ?? mobileCenter.label}
                            </span>
                          </Link>
                        </li>
                      );
                    })()}
                    {mobileRight.map((tab, index) => renderTab(tab, index === 0 ? "col-start-4" : "col-start-5"))}
                  </>
                ) : (
                  mobilePrimary.map((tab) => renderTab(tab))
                )}

                {showMore && (
                  <li className={isElevated ? "col-start-5 row-start-1" : undefined}>
                    <MobileMoreDrawer
                      role={role}
                      secondaryTabs={mobileSecondary}
                      active={moreActive}
                      unread={unread}
                    />
                  </li>
                )}
              </ul>
            </nav>
          );
        })()}
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <RoleProvider>
      <ShellInner>{children}</ShellInner>
    </RoleProvider>
  );
}

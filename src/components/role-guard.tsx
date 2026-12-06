import { useEffect, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { useRole, type RoleId } from "@/lib/roles";
import { useUserRoles } from "@/lib/user-roles";

export function RoleGuard({
  allowedRoles,
  children,
  fallbackPath = "/account",
  allowClaimOnlyAccess = false,
}: {
  allowedRoles: RoleId[];
  children: ReactNode;
  fallbackPath?: string;
  allowClaimOnlyAccess?: boolean;
}) {
  const navigate = useNavigate();
  const { role: activeRole } = useRole();
  const { roles, isLoading, isAuthenticated, primaryRole, switchWorkspace } = useUserRoles();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      void navigate({ to: "/auth" as never, replace: true });
    }
  }, [isAuthenticated, isLoading, navigate]);

  if (isLoading) {
    return (
      <div className="mx-auto flex min-h-48 max-w-xl items-center justify-center" role="status">
        <span className="h-7 w-7 animate-spin rounded-full border-2 border-primary/25 border-t-primary" />
        <span className="sr-only">Memeriksa akses workspace</span>
      </div>
    );
  }

  if (!isAuthenticated) return null;
  if (
    roles.some((role) => allowedRoles.includes(role)) ||
    (roles.includes(activeRole.id) && allowedRoles.includes(activeRole.id))
  ) {
    return children;
  }
  if (allowClaimOnlyAccess) return children;

  const returnRole = roles.includes(activeRole.id)
    ? activeRole.id
    : primaryRole && roles.includes(primaryRole)
      ? primaryRole
      : roles[0];
  return (
    <section className="mx-auto max-w-xl py-12" role="alert">
      <div className="border-l-4 border-warning bg-card p-6">
        <ShieldAlert className="h-8 w-8 text-warning" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-bold text-foreground">Akses Ditolak (403)</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Akun Anda belum memiliki izin resmi untuk halaman ini. Peran aktif tidak berubah. Buka
          Beranda, atau periksa pengajuan dan peran yang tertaut pada halaman Akun.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          {returnRole && (
            <button
              type="button"
              onClick={() => void switchWorkspace(returnRole).catch(() => undefined)}
              className="inline-flex min-h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Kembali ke Dashboard Utama
            </button>
          )}
          <Link
            to="/"
            className="inline-flex min-h-10 items-center justify-center rounded-md border px-4 text-sm font-semibold transition-colors hover:bg-muted"
          >
            Beranda
          </Link>
          <Link
            to="/account"
            className="inline-flex min-h-10 items-center justify-center rounded-md border px-4 text-sm font-semibold transition-colors hover:bg-muted"
          >
            Periksa Akun
          </Link>
          {!returnRole && fallbackPath !== "/account" && (
            <button
              type="button"
              onClick={() => void navigate({ to: fallbackPath as never })}
              className="inline-flex min-h-10 items-center justify-center rounded-md border px-4 text-sm font-semibold transition-colors hover:bg-muted"
            >
              {fallbackPath === "/account" ? "Buka Akun" : "Lanjutkan"}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
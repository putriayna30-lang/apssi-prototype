import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { PageHeader, Panel } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import {
  AUTH_REDIRECT_KEY,
  isSafeAuthRedirect,
  resolvePostAuthRedirect,
  safeAuthRedirect,
} from "@/lib/auth-redirect";

export const Route = createFileRoute("/auth_/callback")({
  validateSearch: (search: Record<string, unknown>) => ({
    redirect: typeof search["redirect"] === "string" ? search["redirect"] : undefined,
  }),
  head: () => ({ meta: [{ title: "Menyelesaikan Masuk · BolaID" }] }),
  component: AuthCallbackPage,
});

function AuthCallbackPage() {
  const { redirect } = Route.useSearch();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let completed = false;
    const finish = (userId: string, recovery = false) => {
      if (completed) return;
      completed = true;
      const storedTarget = window.sessionStorage.getItem(AUTH_REDIRECT_KEY);
      const hashType = new URLSearchParams(window.location.hash.slice(1)).get("type");
      if (recovery || hashType === "recovery") {
        window.sessionStorage.removeItem(AUTH_REDIRECT_KEY);
        void navigate({
          to: "/auth",
          search: { mode: "reset", recovery: true },
          replace: true,
        });
        return;
      }
      const requestedTarget = [redirect, storedTarget].find(isSafeAuthRedirect);
      void (async () => {
        const destination = await resolvePostAuthRedirect(userId, requestedTarget);
        if (destination === "/activate" && requestedTarget) {
          window.sessionStorage.setItem(AUTH_REDIRECT_KEY, requestedTarget);
        } else {
          window.sessionStorage.removeItem(AUTH_REDIRECT_KEY);
        }
        if (!active) return;
        await navigate({ to: safeAuthRedirect(destination) as "/account", replace: true });
      })();
    };
    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) finish(session.user.id, event === "PASSWORD_RECOVERY");
    });
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error || !data.session) {
        setFailed(true);
        return;
      }
      finish(data.session.user.id);
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, [navigate, redirect]);

  return (
    <div className="mx-auto max-w-md">
      <PageHeader
        eyebrow="Akun BolaID"
        title={failed ? "Masuk belum selesai" : "Menyelesaikan masuk"}
      />
      <Panel>
        {failed ? (
          <div className="flex items-start gap-3 text-sm">
            <ShieldAlert className="h-5 w-5 shrink-0 text-warning" />
            <p>
              Sesi tidak dapat diverifikasi.{" "}
              <Link
                to="/auth"
                search={{ redirect: isSafeAuthRedirect(redirect) ? redirect : undefined }}
                className="font-semibold underline"
              >
                Kembali ke halaman masuk
              </Link>
            </p>
          </div>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            Memverifikasi sesi akun Anda…
          </p>
        )}
      </Panel>
    </div>
  );
}

import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { PageHeader, Panel } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import { safeAuthRedirect } from "@/lib/auth-redirect";

const REDIRECT_KEY = "bolaid.after-auth";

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
    const finish = () => {
      if (completed) return;
      completed = true;
      const storedTarget = window.sessionStorage.getItem(REDIRECT_KEY);
      window.sessionStorage.removeItem(REDIRECT_KEY);
      void navigate({
        to: safeAuthRedirect(storedTarget ?? redirect) as "/account",
        replace: true,
      });
    };
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) finish();
    });
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error || !data.session) {
        setFailed(true);
        return;
      }
      finish();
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
                search={{ redirect: safeAuthRedirect(redirect) }}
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

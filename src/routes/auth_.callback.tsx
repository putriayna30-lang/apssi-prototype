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
import {
  authCallbackErrorMessage,
  classifyAccessError,
  type AccessErrorKind,
} from "@/lib/user-facing-errors";
import { clearStaleAuthSession } from "@/lib/auth-session";

export const Route = createFileRoute("/auth_/callback")({
  validateSearch: (search: Record<string, unknown>) => ({
    redirect: typeof search["redirect"] === "string" ? search["redirect"] : undefined,
    error: typeof search["error"] === "string" ? search["error"] : undefined,
    errorCode: typeof search["error_code"] === "string" ? search["error_code"] : undefined,
    errorDescription:
      typeof search["error_description"] === "string" ? search["error_description"] : undefined,
  }),
  head: () => ({ meta: [{ title: "Menyelesaikan Masuk · BolaID" }] }),
  component: AuthCallbackPage,
});

function AuthCallbackPage() {
  const { redirect, error, errorCode, errorDescription } = Route.useSearch();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  const [failureMessage, setFailureMessage] = useState("");
  const [failureKind, setFailureKind] = useState<AccessErrorKind | null>(null);

  useEffect(() => {
    let active = true;
    let completed = false;
    const queryParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.slice(1));
    const callbackError =
      error ?? queryParams.get("error") ?? hashParams.get("error") ?? undefined;
    const callbackCode =
      errorCode ?? queryParams.get("error_code") ?? hashParams.get("error_code") ?? undefined;
    const callbackDescription =
      errorDescription ??
      queryParams.get("error_description") ??
      hashParams.get("error_description") ??
      undefined;

    if (callbackError || callbackCode || callbackDescription) {
      setFailureMessage(authCallbackErrorMessage(callbackCode ?? callbackError, callbackDescription));
      setFailureKind(
        classifyAccessError({ code: callbackCode, message: `${callbackError ?? ""} ${callbackDescription ?? ""}` }),
      );
      setFailed(true);
      return () => {
        active = false;
      };
    }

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
        if (error) void clearStaleAuthSession(supabase);
        setFailureMessage(authCallbackErrorMessage());
        setFailed(true);
        return;
      }
      finish(data.session.user.id);
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, [error, errorCode, errorDescription, navigate, redirect]);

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
            <div className="grid gap-3">
              <p>{failureMessage || "Sesi callback tidak dapat diverifikasi."}</p>
              <div className="flex flex-wrap gap-3">
                <Link to="/" className="font-semibold underline">
                  Beranda
                </Link>
                <Link
                  to="/auth"
                  search={{
                    mode: failureKind === "user-not-found" ? "up" : "in",
                    redirect: isSafeAuthRedirect(redirect) ? redirect : undefined,
                  }}
                  className="font-semibold underline"
                >
                  {failureKind === "user-not-found" ? "Daftar akun" : "Masuk kembali"}
                </Link>
              </div>
            </div>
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

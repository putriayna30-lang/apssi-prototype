import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Eye, EyeOff, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { Btn, PageHeader, Panel, Segmented } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import {
  authCallbackUrl,
  isSafeAuthRedirect,
  resolveSmartRedirect,
  safeAuthRedirect,
} from "@/lib/auth-redirect";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): AuthSearch => ({
    redirect: typeof search["redirect"] === "string" ? search["redirect"] : undefined,
    intent: ["parent", "player", "scout"].includes(String(search["intent"]))
      ? (search["intent"] as SignupIntent)
      : undefined,
    mode: ["in", "up", "reset"].includes(String(search["mode"]))
      ? (search["mode"] as AuthMode)
      : undefined,
    recovery: search["recovery"] === true || search["recovery"] === "true",
  }),
  head: () => ({
    meta: [
      { title: "Masuk · BolaID" },
      {
        name: "description",
        content: "Masuk ke akun BolaID untuk panitia, pelatih, dan orang tua.",
      },
      { property: "og:title", content: "Masuk · BolaID" },
      { property: "og:description", content: "Masuk atau daftar akun BolaID." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

const REDIRECT_KEY = "bolaid.after-auth";
type AuthMode = "in" | "up" | "reset";
type AuthSearch = {
  redirect?: string | undefined;
  intent?: SignupIntent | undefined;
  mode?: AuthMode | undefined;
  recovery?: boolean | undefined;
};

type SignupIntent = "parent" | "player" | "scout" | "coach" | "club_admin" | "referee" | "general";

const signupIntents: { value: SignupIntent; label: string }[] = [
  { value: "parent", label: "Wali / Orang Tua" },
  { value: "player", label: "Pemain" },
  { value: "scout", label: "Pemantau Bakat" },
  { value: "coach", label: "Pelatih" },
  { value: "club_admin", label: "Pengurus SSB" },
  { value: "referee", label: "Wasit" },
  { value: "general", label: "Umum" },
];

function localizedAuthError(error: unknown) {
  const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
  if (message.includes("invalid login credentials")) return "Email atau kata sandi tidak sesuai.";
  if (message.includes("user already registered") || message.includes("already registered")) {
    return "Akun dengan email ini sudah terdaftar.";
  }
  if (message.includes("password") && (message.includes("least") || message.includes("short"))) {
    return "Kata sandi minimal 8 karakter.";
  }
  if (message.includes("email not confirmed")) return "Konfirmasi email Anda sebelum masuk.";
  if (message.includes("rate limit") || message.includes("too many requests")) {
    return "Terlalu banyak percobaan. Coba kembali beberapa saat lagi.";
  }
  if (message.includes("invalid email")) return "Format email belum sesuai.";
  return "Permintaan belum dapat diproses. Periksa data Anda lalu coba kembali.";
}

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const requestedTarget = isSafeAuthRedirect(search.redirect) ? search.redirect : undefined;
  const [mode, setMode] = useState<AuthMode>(search.recovery ? "reset" : (search.mode ?? "in"));
  const [isRecovery, setIsRecovery] = useState(search.recovery ?? false);
  const [fullName, setFullName] = useState("");
  const [signupIntent, setSignupIntent] = useState<SignupIntent>(search.intent ?? "general");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  const [confirmationPending, setConfirmationPending] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [passwordUpdated, setPasswordUpdated] = useState(false);

  useEffect(() => {
    if (search.intent) setSignupIntent(search.intent);
  }, [search.intent]);

  useEffect(() => {
    if (search.recovery) {
      setMode("reset");
      setIsRecovery(true);
    } else if (search.mode) {
      setMode(search.mode);
    }
  }, [search.mode, search.recovery]);

  useEffect(() => {
    if (isRecovery) return;
    let active = true;
    let redirecting = false;
    const go = async (userId: string) => {
      if (!active || redirecting) return;
      redirecting = true;
      const storedTarget = window.sessionStorage.getItem(REDIRECT_KEY);
      window.sessionStorage.removeItem(REDIRECT_KEY);
      const destination =
        [requestedTarget, storedTarget].find(isSafeAuthRedirect) ??
        (await resolveSmartRedirect(userId));
      if (active) {
        void navigate({ to: safeAuthRedirect(destination) as "/account", replace: true });
      }
    };
    void supabase.auth.getUser().then(({ data, error }) => {
      if (!error && data.user) void go(data.user.id);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) void go(session.user.id);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [isRecovery, navigate, requestedTarget]);

  function rememberRequestedRedirect() {
    if (requestedTarget) window.sessionStorage.setItem(REDIRECT_KEY, requestedTarget);
    else window.sessionStorage.removeItem(REDIRECT_KEY);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if ((mode === "up" || isRecovery) && password.length < 8) {
      toast.error("Kata sandi minimal 8 karakter.");
      return;
    }
    if ((mode === "up" || isRecovery) && password !== confirmPassword) {
      toast.error("Konfirmasi kata sandi belum sama.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === "reset" && !isRecovery) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: authCallbackUrl(window.location.origin),
        });
        if (error) throw error;
        setResetSent(true);
      } else if (isRecovery) {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setPasswordUpdated(true);
      } else {
        rememberRequestedRedirect();
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: authCallbackUrl(window.location.origin),
            data: { full_name: fullName.trim(), role_context: signupIntent },
          },
        });
        if (error) throw error;
        if (!data.session) setConfirmationPending(true);
      }
    } catch (err) {
      toast.error(localizedAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  async function resendConfirmation() {
    setResendBusy(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: authCallbackUrl(window.location.origin) },
      });
      if (error) throw error;
      toast.success("Email konfirmasi telah dikirim ulang.");
    } catch (err) {
      toast.error(localizedAuthError(err));
    } finally {
      setResendBusy(false);
    }
  }

  async function oauth(provider: "google" | "lovable") {
    rememberRequestedRedirect();
    const result = await lovable.auth.signInWithOAuth(provider, {
      redirect_uri: authCallbackUrl(window.location.origin),
    });
    if (result.error) toast.error(localizedAuthError(result.error));
  }

  async function finishPasswordUpdate() {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      toast.error("Kata sandi diperbarui. Silakan masuk dengan kata sandi baru.");
      setIsRecovery(false);
      setPasswordUpdated(false);
      setMode("in");
      return;
    }
    const destination = requestedTarget ?? (await resolveSmartRedirect(data.user.id));
    void navigate({ to: safeAuthRedirect(destination) as "/account", replace: true });
  }

  return (
    <div className="mx-auto max-w-md">
      <PageHeader
        eyebrow="Akun BolaID"
        title={
          mode === "in"
            ? "Masuk"
            : mode === "up"
              ? "Buat akun BolaID"
              : isRecovery
                ? "Buat kata sandi baru"
                : "Lupa kata sandi"
        }
      />
      <Panel>
        {confirmationPending ? (
          <div className="grid gap-4 text-center" role="status" aria-live="polite">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success-soft text-success">
              <MailCheck className="h-6 w-6" />
            </span>
            <div>
              <h2 className="text-lg font-bold">Periksa Kotak Masuk Email Anda</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Tautan konfirmasi telah dikirim ke{" "}
                <strong className="text-foreground">{email}</strong>. Klik tautan tersebut untuk
                mengaktifkan akun.
              </p>
            </div>
            <Btn variant="outline" type="button" disabled={resendBusy} onClick={resendConfirmation}>
              {resendBusy ? "Mengirim…" : "Kirim Ulang Email"}
            </Btn>
            <button
              type="button"
              className="text-sm font-semibold text-primary underline-offset-4 hover:underline"
              onClick={() => setConfirmationPending(false)}
            >
              Kembali ke formulir
            </button>
          </div>
        ) : resetSent ? (
          <div className="grid gap-4 text-center" role="status" aria-live="polite">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success-soft text-success">
              <MailCheck className="h-6 w-6" />
            </span>
            <div>
              <h2 className="text-lg font-bold">Periksa email Anda</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Jika akun dengan alamat <strong className="text-foreground">{email}</strong>{" "}
                tersedia, tautan untuk mengatur ulang kata sandi akan segera dikirim.
              </p>
            </div>
            <button
              type="button"
              className="text-sm font-semibold text-primary underline-offset-4 hover:underline"
              onClick={() => setResetSent(false)}
            >
              Gunakan email lain
            </button>
          </div>
        ) : passwordUpdated ? (
          <div className="grid gap-4 text-center" role="status" aria-live="polite">
            <h2 className="text-lg font-bold">Kata sandi berhasil diperbarui</h2>
            <p className="text-sm text-muted-foreground">
              Gunakan kata sandi baru untuk melanjutkan.
            </p>
            <Btn type="button" onClick={finishPasswordUpdate}>
              Lanjutkan
            </Btn>
          </div>
        ) : (
          <>
            {mode !== "reset" && !isRecovery && (
              <>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Btn variant="outline" onClick={() => oauth("google")} type="button">
                    Lanjut dengan Google
                  </Btn>
                  <Btn variant="outline" onClick={() => oauth("lovable")} type="button">
                    Lanjut dengan Lovable
                  </Btn>
                </div>
                <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="h-px flex-1 bg-border" /> atau email
                  <span className="h-px flex-1 bg-border" />
                </div>
              </>
            )}
            {mode !== "reset" && !isRecovery ? (
              <Segmented
                value={mode}
                onChange={(nextMode) => setMode(nextMode)}
                options={[
                  { value: "in", label: "Masuk" },
                  { value: "up", label: "Daftar" },
                ]}
              />
            ) : (
              <div className="mb-4 flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-muted-foreground">
                  {isRecovery ? "Atur kata sandi akun" : "Tautan pengaturan kata sandi"}
                </p>
                {!isRecovery && (
                  <button
                    type="button"
                    className="text-sm font-semibold text-primary underline-offset-4 hover:underline"
                    onClick={() => setMode("in")}
                  >
                    Kembali masuk
                  </button>
                )}
              </div>
            )}
            <form onSubmit={submit} className="mt-4 grid gap-3">
              {mode === "up" && (
                <>
                  <label className="grid gap-1 text-sm font-semibold">
                    Nama lengkap
                    <input
                      type="text"
                      required
                      autoComplete="name"
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                      className="h-11 rounded-xl border bg-background px-3 font-normal"
                    />
                  </label>
                  <fieldset className="grid gap-2">
                    <legend className="text-sm font-semibold">Saya mendaftar sebagai</legend>
                    <div className="flex flex-wrap gap-2">
                      {signupIntents.map(({ value, label }) => (
                        <label
                          key={value}
                          className={`cursor-pointer rounded-full border px-3 py-2 text-xs font-semibold transition-colors ${
                            signupIntent === value
                              ? "border-primary bg-secondary text-foreground"
                              : "bg-background text-muted-foreground hover:bg-muted"
                          }`}
                        >
                          <input
                            type="radio"
                            name="signup-intent"
                            value={value}
                            checked={signupIntent === value}
                            onChange={() => setSignupIntent(value)}
                            className="sr-only"
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </>
              )}
              {!isRecovery && (
                <label className="grid gap-1 text-sm font-semibold">
                  Email
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="h-11 rounded-xl border bg-background px-3 font-normal"
                  />
                </label>
              )}
              {(mode === "in" || mode === "up" || isRecovery) && (
                <label className="grid gap-1 text-sm font-semibold">
                  {isRecovery ? "Kata sandi baru" : "Kata sandi"}
                  <span className="relative block">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={mode === "in" && !isRecovery ? undefined : 8}
                      autoComplete={mode === "in" ? "current-password" : "new-password"}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className="h-11 w-full rounded-xl border bg-background px-3 pr-12 font-normal"
                    />
                    <button
                      type="button"
                      className="absolute inset-y-0 right-1 inline-flex w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                      aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                      onClick={() => setShowPassword((visible) => !visible)}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </span>
                </label>
              )}
              {(mode === "up" || isRecovery) && (
                <label className="grid gap-1 text-sm font-semibold">
                  Konfirmasi kata sandi
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    className="h-11 rounded-xl border bg-background px-3 font-normal"
                  />
                </label>
              )}
              {mode === "in" && (
                <button
                  type="button"
                  className="justify-self-end text-sm font-semibold text-primary underline-offset-4 hover:underline"
                  onClick={() => {
                    setMode("reset");
                    setResetSent(false);
                  }}
                >
                  Lupa kata sandi?
                </button>
              )}
              <Btn type="submit" disabled={busy} size="lg">
                {busy
                  ? "Memproses…"
                  : mode === "in"
                    ? "Masuk"
                    : mode === "up"
                      ? "Buat akun"
                      : isRecovery
                        ? "Simpan kata sandi baru"
                        : "Kirim tautan reset"}
              </Btn>
            </form>
          </>
        )}
      </Panel>
    </div>
  );
}

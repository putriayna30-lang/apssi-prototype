import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { MailCheck, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Btn, PageHeader, Panel } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import {
  AUTH_REDIRECT_KEY,
  authCallbackUrl,
  resolvePostAuthRedirect,
  safeAuthRedirect,
} from "@/lib/auth-redirect";
import { clearStaleAuthSession } from "@/lib/auth-session";

export const Route = createFileRoute("/activate")({
  head: () => ({ meta: [{ title: "Aktivasi Akun · BolaID" }] }),
  component: ActivatePage,
});

const onboardingIntents = [
  { value: "parent", label: "Wali / Orang Tua", detail: "Mengelola akun keluarga dan menautkan pemain." },
  { value: "player", label: "Pemain", detail: "Menghubungkan akun dengan Football ID pemain." },
  { value: "coach", label: "Pelatih", detail: "Melanjutkan proses profil dan lisensi kepelatihan." },
  { value: "club_admin", label: "Pengurus SSB", detail: "Mendaftarkan atau mengelola SSB." },
  { value: "referee", label: "Wasit", detail: "Melanjutkan proses lisensi dan akreditasi." },
  { value: "scout", label: "Pemantau Bakat", detail: "Melanjutkan proses profil dan verifikasi scout." },
  { value: "general", label: "Umum / Belum menentukan", detail: "Menjelajahi BolaID tanpa memilih jalur khusus." },
] as const;

type OnboardingIntent = (typeof onboardingIntents)[number]["value"];

function ActivatePage() {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [emailConfirmed, setEmailConfirmed] = useState(false);
  const [bolaId, setBolaId] = useState("");
  const [selectedIntent, setSelectedIntent] = useState<OnboardingIntent | "">("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pageError, setPageError] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      const { data, error } = await supabase.auth.getUser();
      if (!active) return;
      if (error || !data.user) {
        if (error) await clearStaleAuthSession(supabase);
        void navigate({ to: "/auth", search: { redirect: "/activate" }, replace: true });
        return;
      }

      setUserId(data.user.id);
      setEmail(data.user.email ?? null);
      const confirmed = Boolean(data.user.email_confirmed_at);
      setEmailConfirmed(confirmed);
      if (!confirmed) {
        setLoading(false);
        return;
      }

      const [profileResult, onboardingResult] = await Promise.all([
        supabase.from("profiles").select("bola_id").eq("id", data.user.id).maybeSingle(),
        supabase
          .from("account_onboarding")
          .select("selected_intent, completed_at")
          .eq("user_id", data.user.id)
          .maybeSingle(),
      ]);
      if (!active) return;
      if (profileResult.error || onboardingResult.error) {
        setPageError("Status aktivasi belum dapat dimuat. Coba muat ulang halaman.");
        setLoading(false);
        return;
      }
      setBolaId(profileResult.data?.bola_id ?? "");
      if (onboardingResult.data?.completed_at) {
        const destination = await resolvePostAuthRedirect(data.user.id);
        void navigate({ to: safeAuthRedirect(destination) as "/account", replace: true });
        return;
      }
      setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [navigate]);

  async function resendConfirmation() {
    if (!email) return;
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: authCallbackUrl(window.location.origin) },
    });
    if (error) toast.error("Email konfirmasi belum dapat dikirim ulang.");
    else toast.success("Email konfirmasi telah dikirim ulang.");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId || !emailConfirmed || !selectedIntent) return;
    setBusy(true);
    setPageError("");
    try {
      const { error } = await supabase.rpc("complete_account_onboarding", {
        p_selected_intent: selectedIntent,
      });
      if (error) throw error;

      const requestedTarget = window.sessionStorage.getItem(AUTH_REDIRECT_KEY);
      const destination = await resolvePostAuthRedirect(userId, requestedTarget ?? undefined);
      window.sessionStorage.removeItem(AUTH_REDIRECT_KEY);
      toast.success("Pilihan aktivasi tersimpan.");
      await navigate({ to: safeAuthRedirect(destination) as "/account", replace: true });
    } catch {
      setPageError("Pilihan belum dapat disimpan. Coba kembali beberapa saat lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader eyebrow="Aktivasi akun baru" title="Pilih jalur BolaID Anda" />
      {loading ? (
        <Panel>
          <p role="status" className="text-sm text-muted-foreground">Memeriksa status akun…</p>
        </Panel>
      ) : !emailConfirmed ? (
        <Panel className="grid gap-4">
          <div className="flex items-start gap-3">
            <MailCheck className="h-5 w-5 shrink-0 text-warning" />
            <div>
              <h2 className="font-bold">Konfirmasi email terlebih dahulu</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Pilihan jalur aktivasi tersedia setelah alamat email akun Anda dikonfirmasi.
              </p>
            </div>
          </div>
          <Btn type="button" variant="outline" onClick={resendConfirmation} disabled={!email}>
            Kirim Ulang Email Konfirmasi
          </Btn>
        </Panel>
      ) : pageError && !userId ? (
        <Panel className="text-sm text-destructive">{pageError}</Panel>
      ) : (
        <Panel>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b pb-4">
            <div>
              <p className="text-xs font-semibold uppercase text-muted-foreground">Email terverifikasi</p>
              <p className="mt-1 text-sm font-medium">{email}</p>
            </div>
            {bolaId && (
              <p className="rounded-md border px-3 py-2 font-mono text-sm font-bold" aria-label="BolaID akun">
                {bolaId}
              </p>
            )}
          </div>
          <p className="mb-4 text-sm text-muted-foreground">
            Pilihan ini menyimpan jalur yang Anda minati. Pilihan tidak memberikan hak akses; peran
            resmi tetap mengikuti proses klaim, keanggotaan, lisensi, dan verifikasi.
          </p>
          <form onSubmit={submit} className="grid gap-4">
            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-bold">Saya ingin menggunakan BolaID sebagai</legend>
              {onboardingIntents.map((intent) => (
                <label
                  key={intent.value}
                  className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors ${
                    selectedIntent === intent.value ? "border-primary bg-secondary/60" : "hover:bg-muted/60"
                  }`}
                >
                  <input
                    type="radio"
                    name="activation-intent"
                    value={intent.value}
                    checked={selectedIntent === intent.value}
                    onChange={() => setSelectedIntent(intent.value)}
                    className="mt-1 accent-primary"
                  />
                  <span>
                    <span className="block text-sm font-semibold">{intent.label}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{intent.detail}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            {pageError && <p role="alert" className="text-sm text-destructive">{pageError}</p>}
            <Btn type="submit" disabled={!selectedIntent || busy || !userId}>
              {busy ? "Menyimpan…" : "Simpan pilihan dan lanjutkan"}
            </Btn>
          </form>
        </Panel>
      )}
      {pageError && !loading && !emailConfirmed && (
        <p role="alert" className="mt-3 flex items-center gap-2 text-sm text-destructive">
          <ShieldAlert className="h-4 w-4" /> {pageError}
        </p>
      )}
    </div>
  );
}
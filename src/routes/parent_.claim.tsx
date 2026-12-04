import { createFileRoute, Link } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { PageHeader, Panel } from "@/components/kit";
import { ParentLinkClaim } from "@/components/parent-link-claim";
import { useSessionUserId } from "@/components/player-record";

export const Route = createFileRoute("/parent_/claim")({
  head: () => ({
    meta: [
      { title: "Tautkan Anak · BolaID" },
      { name: "description", content: "Kirim permintaan tautan wali ke SSB anak." },
    ],
  }),
  component: ParentClaimPage,
});

function ParentClaimPage() {
  const userId = useSessionUserId();
  if (userId === undefined) {
    return <p className="text-sm text-muted-foreground">Memeriksa sesi akun…</p>;
  }
  if (!userId) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader eyebrow="Portal orang tua" title="Tautkan anak" />
        <Panel className="flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 shrink-0 text-warning" />
          <p className="text-sm">
            Masuk ke akun wali untuk mengirim permintaan tautan.{" "}
            <Link
              to="/auth"
              search={{ redirect: "/parent/claim" }}
              className="font-semibold underline"
            >
              Masuk
            </Link>
          </p>
        </Panel>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Portal orang tua" title="Tautkan anak" />
      <ParentLinkClaim userId={userId} />
    </div>
  );
}

import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/referee_/report")({
  head: () => ({
    meta: [
      { title: "Penugasan Wasit · BolaID" },
      {
        name: "description",
        content: "Pilih pertandingan yang ditugaskan untuk membuka match sheet digital.",
      },
    ],
  }),
  component: LegacyRefereeReportRedirect,
});

function LegacyRefereeReportRedirect() {
  return <Navigate to="/referee" replace />;
}

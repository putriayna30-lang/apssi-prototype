import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/coach_/teams")({
  head: () => ({
    meta: [
      { title: "Line-up & Laga · BolaID" },
      { name: "description", content: "Buka line-up dan penugasan pertandingan." },
      { property: "og:title", content: "Line-up & Laga · BolaID" },
      { property: "og:description", content: "Buka line-up dan penugasan pertandingan." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <Navigate to="/coach/match-lineup" replace />,
});

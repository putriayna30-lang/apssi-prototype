import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { PageHeader, Segmented } from "@/components/kit";
import { FilanesiaSessionBuilder } from "@/components/filanesia-session-builder";
import { CoachingExerciseCatalog } from "@/components/coaching-exercise-catalog";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/coach_/knowledge")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", search: { redirect: location.pathname } });
    return { user: data.user };
  },
  head: () => ({
    meta: [
      { title: "Knowledge Hub & Session Plan Filanesia · APSSI BolaID" },
      { name: "description", content: "Katalog latihan, diskusi pelatih, dan pembuat rencana sesi berbasis Filanesia." },
    ],
  }),
  component: KnowledgeHubPage,
});

function KnowledgeHubPage() {
  const [tab, setTab] = useState<"catalog" | "builder" | "exercise">("catalog");

  return (
    <div>
      <PageHeader eyebrow="Coaching Knowledge Hub" title="Session Plan Filanesia" />
      <Segmented
        className="mb-4"
        value={tab}
        onChange={(value) => setTab(value as typeof tab)}
        options={[
          { value: "catalog", label: "Katalog & Inspirasi Latihan" },
          { value: "builder", label: "Session Plan Builder" },
          { value: "exercise", label: "Exercise Library" },
        ]}
      />
      {tab === "catalog" && <CoachingExerciseCatalog />}
      {tab === "builder" && <FilanesiaSessionBuilder />}
      {tab === "exercise" && <CoachingExerciseCatalog tab="public" />}
    </div>
  );
}

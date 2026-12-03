import { createFileRoute, redirect } from "@tanstack/react-router";
import { OrganizerDrawWorkbench } from "@/components/organizer-draw-workbench";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/organizer_/draw")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) throw redirect({ to: "/auth", search: { redirect: location.pathname } });
    const { data: roles, error } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userData.user.id);
    if (error) throw error;
    if (!roles.some((item) => item.role === "organizer" || item.role === "admin")) {
      throw redirect({ to: "/organizer" });
    }
  },
  head: () => ({
    meta: [
      { title: "Drawing & Jadwal · BolaID" },
      { name: "description", content: "Bagan grup, lapangan, dan wasit." },
      { property: "og:title", content: "Drawing & Jadwal · BolaID" },
      { property: "og:description", content: "Bagan grup, lapangan, dan wasit." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OrganizerDrawPage,
});

function OrganizerDrawPage() {
  return <OrganizerDrawWorkbench />;
}

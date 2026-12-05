import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_PHASES,
  calculateTotalDuration,
  canCreateCoachingContent,
  filterExerciseCatalog,
  filanesiaSessionPlanSchema,
  recommendCoachingPoints,
  type ExerciseCatalogItem,
} from "@/lib/filanesia";

describe("Filanesia session plans", () => {
  it("calculates 4 phase durations cumulatively", () => {
    expect(calculateTotalDuration(DEFAULT_PHASES)).toBe(80);
  });

  it("validates a complete 4-phase structured session plan", () => {
    const result = filanesiaSessionPlanSchema.safeParse({
      title: "Build-up 4-3-3",
      training_objective: "Membentuk rest defense dan progresi lewat pivot",
      age_group: "U14-U17",
      filanesia_moment: "attacking",
      category: "Filanesia 4-3-3",
      player_count: 14,
      equipment: ["Bola", "Cone"],
      coaching_points: recommendCoachingPoints("attacking"),
      visibility: "private",
      publication_status: "draft",
      phases: DEFAULT_PHASES,
    });
    expect(result.success).toBe(true);

    const incomplete = filanesiaSessionPlanSchema.safeParse({
      title: "Plan tidak lengkap",
      training_objective: "Latihan",
      age_group: "U10-U13",
      filanesia_moment: "general",
      player_count: 12,
      equipment: [],
      coaching_points: [],
      visibility: "private",
      publication_status: "draft",
      phases: DEFAULT_PHASES.slice(0, 2),
    });
    expect(incomplete.success).toBe(false);
  });

  it("filters catalog by age, Filanesia moment, and text topic", () => {
    const items: ExerciseCatalogItem[] = [
      { id: "1", title: "Rondo Segitiga", topic: "Passing-Receiving", age_group: "U10-U13", filanesia_moment: "attacking" },
      { id: "2", title: "Press Kolektif", topic: "Defending", age_group: "U14-U17", filanesia_moment: "defending" },
      { id: "3", title: "Counter 3v2", topic: "Transition", age_group: "U14-U17", filanesia_moment: "transition_to_attack" },
    ];

    expect(filterExerciseCatalog(items, "U14-U17", "all", "").map((item) => item.id)).toEqual(["2", "3"]);
    expect(filterExerciseCatalog(items, "all", "attacking", "rondo").map((item) => item.id)).toEqual(["1"]);
    expect(filterExerciseCatalog(items, "all", "defending", "defending").map((item) => item.id)).toEqual(["2"]);
  });

  it("allows only coaches or association admins to create coaching content", () => {
    expect(canCreateCoachingContent(true, false)).toBe(true);
    expect(canCreateCoachingContent(false, true)).toBe(true);
    expect(canCreateCoachingContent(false, false)).toBe(false);
  });

  it("includes migration tables, bucket, session link, and clone RPC", () => {
    const migration = readFileSync("supabase/migrations/20261207100000_coaching_knowledge_hub_and_session_plans.sql", "utf8");
    expect(migration).toContain("coaching-diagrams");
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS public.coaching_drills");
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS public.coaching_session_plans");
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS public.coaching_comments");
    expect(migration).toContain("session_plan_id uuid REFERENCES public.coaching_session_plans");
    expect(migration).toContain("CREATE OR REPLACE FUNCTION public.clone_session_plan");
  });
});

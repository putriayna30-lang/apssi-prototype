import { createElement } from "react";
import { render, screen } from "@testing-library/react";
import { createMemoryHistory, createRootRoute, createRoute, Outlet, RouterProvider, createRouter } from "@tanstack/react-router";
import { describe, expect, it, vi } from "vitest";
import { TournamentMatchCard } from "../src/components/tournament-bracket-viewer";
import {
  groupMatchesByGroup,
  groupMatchesByRound,
  groupMatchesByStage,
  tournamentStageLabels,
} from "../src/lib/tournament-bracket";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

describe("tournament bracket grouping", () => {
  it("orders elimination stages in bracket order", () => {
    const matches = [
      { id: "final", stage: "final" },
      { id: "quarter", stage: "quarter_final" },
      { id: "semi", stage: "semi_final" },
      { id: "third", stage: "third_place" },
      { id: "round-16", stage: "round_of_16" },
      { id: "round-32", stage: "round_of_32" },
    ];

    const grouped = groupMatchesByStage(matches);

    expect([...grouped.keys()]).toEqual([
      "round_of_32",
      "round_of_16",
      "quarter_final",
      "semi_final",
      "final",
      "third_place",
    ]);
  });

  it("groups matches by group name", () => {
    const matches = [
      { id: "a-1", group_name: "Grup A" },
      { id: "b-1", group_name: "Grup B" },
      { id: "a-2", group_name: "Grup A" },
      { id: "ungrouped", group_name: null },
    ];

    const grouped = groupMatchesByGroup(matches);

    expect([...grouped.keys()]).toEqual(["Grup A", "Grup B"]);
    expect(grouped.get("Grup A")?.map((match) => match.id)).toEqual(["a-1", "a-2"]);
  });

  it("groups rounds numerically", () => {
    const matches = [
      { id: "round-10", round_number: 10 },
      { id: "round-2", round_number: 2 },
      { id: "round-1", round_number: 1 },
    ];

    const grouped = groupMatchesByRound(matches);

    expect([...grouped.keys()]).toEqual([1, 2, 10]);
  });

  it("provides Indonesian labels for each supported stage", () => {
    expect(tournamentStageLabels).toMatchObject({
      round_of_32: "32 Besar",
      round_of_16: "16 Besar",
      quarter_final: "Perempat Final",
      semi_final: "Semi Final",
      final: "Final",
      third_place: "Perebutan Juara 3",
      group: "Fase Grup",
      swiss_round: "Babak Swiss",
    });
  });

  it("renders a match card with its TanStack match-sheet link", async () => {
    const match = {
      id: "match-42",
      home_team: "SSB Garuda",
      away_team: "SSB Bintang",
      home_score: 2,
      away_score: 1,
      stage: "final",
      group_name: null,
      round_number: 4,
      match_order: 12,
      kickoff_at: "2026-12-05T08:30:00.000Z",
      status: "completed",
      venue: "Stadion Utama",
    };
    const rootRoute = createRootRoute({
      component: () => createElement(Outlet),
    });
    const indexRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: "/",
      component: () => createElement(TournamentMatchCard, { match, index: 0 }),
    });
    const matchRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: "/match/$matchId",
      component: () => null,
    });
    const router = createRouter({
      routeTree: rootRoute.addChildren([indexRoute, matchRoute]),
      history: createMemoryHistory({ initialEntries: ["/"] }),
    });
    await router.load();

    render(createElement(RouterProvider, { router }));

    expect(screen.getByText("SSB Garuda")).toBeInTheDocument();
    expect(screen.getByText("SSB Bintang")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Lihat Match Sheet" })).toHaveAttribute(
      "href",
      "/match/match-42",
    );
  });
});
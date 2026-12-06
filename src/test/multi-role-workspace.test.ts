import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  getUser: vi.fn(),
  onAuthStateChange: vi.fn(),
  rpc: vi.fn(),
  navigate: vi.fn(),
  roleHook: null as null | (() => Record<string, unknown>),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: mocks.from,
    rpc: mocks.rpc,
    auth: {
      getUser: mocks.getUser,
      onAuthStateChange: mocks.onAuthStateChange,
    },
  },
}));

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) =>
      createElement("a", { href: to, className }, children),
    useNavigate: () => mocks.navigate,
  };
});

vi.mock("@/lib/roles", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/roles")>();
  return { ...actual, useRole: () => ({ role: actual.roleById("parent") }) };
});

vi.mock("@/lib/user-roles", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/user-roles")>();
  return {
    ...actual,
    useUserRoles: () => mocks.roleHook?.() ?? actual.useUserRoles(),
  };
});

import { RoleGuard } from "@/components/role-guard";
import { resolveSmartRedirect } from "@/lib/auth-redirect";
import { useUserRoles } from "@/lib/user-roles";

const tables = new Map<string, unknown>();
let preferences: Record<string, unknown> | null = null;

function makeWrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return createElement(QueryClientProvider, { client: queryClient }, children);
}

beforeEach(() => {
  vi.clearAllMocks();
  tables.clear();
  preferences = null;
  mocks.roleHook = null;
  mocks.getUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
  mocks.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  mocks.rpc.mockResolvedValue({
    data: { roles: ["coach", "parent"], primary_role: "coach", club_names: [], official_position: null },
    error: null,
  });
  mocks.from.mockImplementation((table: string) => {
    const query: Record<string, ReturnType<typeof vi.fn>> = {};
    for (const method of ["select", "eq", "in", "lte", "gte", "limit"]) {
      query[method] = vi.fn(() => query);
    }
    query["maybeSingle"] = vi.fn(async () => ({
      data: table === "profiles" ? (preferences ? { preferences } : null) : (tables.get(table) ?? null),
      error: null,
    }));
    return query;
  });
});

describe("multi-role workspace access", () => {
  it("detects coach and parent as multiple verified roles", async () => {
    const { result } = renderHook(() => useUserRoles(), { wrapper: makeWrapper });

    await waitFor(() => expect(result.current.isMultiRole).toBe(true));
    expect(result.current.roles).toEqual(["coach", "parent"]);
  });

  it("persists and validates the selected role before navigating", async () => {
    const { result } = renderHook(() => useUserRoles(), { wrapper: makeWrapper });
    await waitFor(() => expect(result.current.isMultiRole).toBe(true));

    await act(async () => {
      await result.current.switchWorkspace("parent");
    });

    expect(window.localStorage.getItem("bolaid.role")).toBe("parent");
    expect(mocks.rpc).toHaveBeenCalledWith("set_user_active_role", { p_role: "parent" });
    expect(mocks.navigate).toHaveBeenCalledWith({ to: "/parent" });
  });

  it("prefers a valid last_active_role for the smart redirect", async () => {
    preferences = { last_active_role: "parent" };

    await expect(resolveSmartRedirect("user-1")).resolves.toBe("/parent");
    expect(mocks.rpc).toHaveBeenCalledWith("get_user_active_roles", { p_user_id: "user-1" });
  });

  it("ignores an expired last_active_role and uses the hierarchy fallback", async () => {
    preferences = { last_active_role: "ssb" };
    tables.set("coach_apssi_profiles", { id: "coach-profile" });

    await expect(resolveSmartRedirect("user-1")).resolves.toBe("/coach");
  });

  it("blocks a protected workspace when no verified role is allowed", () => {
    mocks.roleHook = () => ({
      roles: ["parent"],
      isLoading: false,
      isAuthenticated: true,
      primaryRole: "parent",
      switchWorkspace: vi.fn(),
    });

    render(
      createElement(
        RoleGuard,
        {
          allowedRoles: ["ssb"],
          children: createElement("p", null, "Protected finance content"),
        },
      ),
    );

    expect(screen.getByRole("heading", { name: "Akses Ditolak (403)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kembali ke Dashboard Utama" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Beranda" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Periksa Akun" })).toHaveAttribute("href", "/account");
    expect(screen.queryByText("Protected finance content")).not.toBeInTheDocument();
  });

  it("offers homepage and account recovery when the user has no active roles", () => {
    mocks.roleHook = () => ({
      roles: [],
      isLoading: false,
      isAuthenticated: true,
      primaryRole: null,
      switchWorkspace: vi.fn(),
    });

    render(
      createElement(RoleGuard, {
        allowedRoles: ["ssb"],
        children: createElement("p", null, "Protected finance content"),
      }),
    );

    expect(screen.getByRole("link", { name: "Beranda" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Periksa Akun" })).toHaveAttribute("href", "/account");
    expect(screen.queryByRole("button", { name: "Buka Akun" })).not.toBeInTheDocument();
  });

  it("allows authenticated users to reach only the parent consent claim surface", () => {
    mocks.roleHook = () => ({
      roles: ["coach"],
      isLoading: false,
      isAuthenticated: true,
      primaryRole: "coach",
      switchWorkspace: vi.fn(),
    });

    render(
      createElement(RoleGuard, {
        allowedRoles: ["parent"],
        allowClaimOnlyAccess: true,
        children: createElement("p", null, "Parent claim form"),
      }),
    );

    expect(screen.getByText("Parent claim form")).toBeInTheDocument();
    expect(mocks.roleHook?.()).toMatchObject({ roles: ["coach"] });
  });
});
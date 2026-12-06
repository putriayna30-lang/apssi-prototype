import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { roleById, roles, type RoleId } from "@/lib/roles";

type ActiveRolesResult = {
  roles: RoleId[];
  primary_role: RoleId | null;
  club_names: string[];
  official_position: string | null;
};

type RoleRpcClient = {
  rpc: (
    functionName: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

const rpcClient = supabase as unknown as RoleRpcClient;
const isRoleId = (value: unknown): value is RoleId =>
  typeof value === "string" && roles.some((role) => role.id === value);

export function useUserRoles() {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [authResolved, setAuthResolved] = useState(false);

  useEffect(() => {
    let active = true;
    void supabase.auth
      .getUser()
      .then(({ data }) => {
        if (active) setUserId(data.user?.id ?? null);
      })
      .catch(() => {
        if (active) setUserId(null);
      })
      .finally(() => {
        if (active) setAuthResolved(true);
      });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setUserId(session?.user.id ?? null);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const query = useQuery({
    queryKey: ["user-active-roles", userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<ActiveRolesResult> => {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user || authData.user.id !== userId) throw new Error("Sesi pengguna berubah");
      const { data, error } = await rpcClient.rpc("get_user_active_roles", {
        p_user_id: authData.user.id,
      });
      if (error) throw error;
      const result = data as Partial<ActiveRolesResult> | null;
      return {
        roles: Array.isArray(result?.roles) ? result.roles.filter(isRoleId) : [],
        primary_role: isRoleId(result?.primary_role) ? result.primary_role : null,
        club_names: Array.isArray(result?.club_names) ? result.club_names : [],
        official_position: result?.official_position ?? null,
      };
    },
  });

  const activeRoles = query.data?.roles ?? [];
  const switchWorkspace = async (targetRole: RoleId) => {
    if (!activeRoles.includes(targetRole)) throw new Error("Role tidak sah untuk akun ini");
    const previousRole = window.localStorage.getItem("bolaid.role");
    window.localStorage.setItem("bolaid.role", targetRole);
    const { error } = await rpcClient.rpc("set_user_active_role", { p_role: targetRole });
    if (error) {
      if (previousRole) window.localStorage.setItem("bolaid.role", previousRole);
      else window.localStorage.removeItem("bolaid.role");
      toast.error(error.message);
      throw error;
    }

    const target = roleById(targetRole).tabs[0];
    if (!target) throw new Error("Workspace belum memiliki halaman utama");
    if (target.search) {
      await navigate({ to: target.to as never, search: target.search as never });
    } else {
      await navigate({ to: target.to as never });
    }
    toast.success(`Beralih ke workspace ${roleById(targetRole).label}`);
    await query.refetch();
  };

  return {
    roles: activeRoles,
    isLoading: !authResolved || (Boolean(userId) && query.isLoading),
    isMultiRole: activeRoles.length > 1,
    hasRole: (roleId: RoleId) => activeRoles.includes(roleId),
    primaryRole: query.data?.primary_role ?? null,
    isAuthenticated: Boolean(userId),
    switchWorkspace,
  };
}
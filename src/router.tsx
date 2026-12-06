import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { accessErrorMessage, classifyAccessError } from "@/lib/user-facing-errors";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  // One client per request: a module-level QueryClient leaks cached data between SSR requests.
  const notifyAccessError = (error: unknown) => {
    const kind = classifyAccessError(error);
    if (!kind || typeof window === "undefined") return;

    const secondaryAction =
      kind === "user-not-found"
        ? { label: "Daftar akun", href: "/auth?mode=up" }
        : kind === "unauthorized"
          ? { label: "Masuk", href: "/auth" }
          : { label: "Periksa akun", href: "/account" };

    toast.error(accessErrorMessage(kind), {
      duration: 10_000,
      action: {
        label: "Beranda",
        onClick: () => window.location.assign("/"),
      },
      cancel: {
        label: secondaryAction.label,
        onClick: () => window.location.assign(secondaryAction.href),
      },
    });
  };
  const queryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: notifyAccessError,
    }),
    mutationCache: new MutationCache({ onError: notifyAccessError }),
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    // Lets Query own freshness; set caching defaults on the QueryClient, not the router.
    defaultPreloadStaleTime: 0,
  });

  return router;
};

import { Link } from "@tanstack/react-router";
import { Check, ChevronsUpDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { roleById, useRole } from "@/lib/roles";
import { useUserRoles } from "@/lib/user-roles";
import { cn } from "@/lib/utils";

export function WorkspaceSwitcher({ className }: { className?: string }) {
  const { role: currentRole } = useRole();
  const { roles: availableRoles, isMultiRole, switchWorkspace } = useUserRoles();
  const ActiveIcon = currentRole.icon;

  if (!isMultiRole) {
    return (
      <div
        className={cn(
          "flex min-h-10 items-center gap-2 rounded-md border border-border bg-card px-3 text-sm text-foreground",
          className,
        )}
        aria-label={`Workspace aktif: ${currentRole.label}`}
      >
        <ActiveIcon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <span className="truncate">{currentRole.label}</span>
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex min-h-11 w-full items-center gap-2 rounded-md border border-border bg-card px-3 text-left text-foreground transition-colors hover:bg-accent",
            className,
          )}
          aria-label={`Workspace: ${currentRole.label}`}
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
            {currentRole.initials}
          </span>
          <ActiveIcon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">
            Workspace: {currentRole.label}
          </span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-[var(--radix-dropdown-menu-trigger-width)]">
        {availableRoles.map((roleId) => {
          const knownRole = roleById(roleId);
          const label = knownRole.label;
          const Icon = knownRole.icon;
          return (
            <DropdownMenuItem
              key={roleId}
              onSelect={() => {
                if (roleId !== currentRole.id) void switchWorkspace(roleId).catch(() => undefined);
              }}
              className="min-h-10"
              aria-current={roleId === currentRole.id ? "page" : undefined}
            >
              <Icon className="h-4 w-4 text-primary" />
              <span className="flex-1">{label}</span>
              {roleId === currentRole.id && <Check className="h-4 w-4" aria-label="Aktif" />}
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="min-h-10">
          <Link to="/account">Kelola Semua Peran</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
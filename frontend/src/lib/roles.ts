import type { Role } from "@/types/api";

const ROLE_LABELS: Record<Role, string> = {
  SUDO: "sudo",
  OWNER: "dueño",
  ADMIN: "supervisor",
  USER: "user",
};

export function getRoleLabel(role: string | null | undefined): string {
  return ROLE_LABELS[role as Role] ?? role?.toLowerCase() ?? "";
}

/** Roles that manage the shop: support (sudo), the shop owner and supervisors (ADMIN). */
export const MANAGER_ROLES: readonly string[] = ["SUDO", "OWNER", "ADMIN"];

export function isManagerRole(role: string | null | undefined): boolean {
  return role != null && MANAGER_ROLES.includes(role);
}

/**
 * Decisions about money and things hard to undo: change prices or costs, see Reportes, cancel an
 * account (forgive a debt), delete clients or products. Owner and sudo; not the supervisor.
 */
export function isOwnerRole(role: string | null | undefined): boolean {
  return role === "SUDO" || role === "OWNER";
}

/** Only the shop owner fills in the shop's data (name, RUC). Sudo owns the platform, not the shop. */
export function canEditStore(role: string | null | undefined): boolean {
  return role === "OWNER";
}

export { ROLE_LABELS };

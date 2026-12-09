const ROLE_LABELS = {
  SUDO: "sudo",
  OWNER: "dueño",
  ADMIN: "supervisor",
  USER: "user",
  ACCESS: "acceso",
};

export function getRoleLabel(role) {
  return ROLE_LABELS[role] ?? role?.toLowerCase?.() ?? "";
}

/** Roles that manage the shop: support (sudo), the shop owner and supervisors (ADMIN). */
export const MANAGER_ROLES = ["SUDO", "OWNER", "ADMIN"];

export function isManagerRole(role) {
  return MANAGER_ROLES.includes(role);
}

/**
 * Decisions about money and things hard to undo: change prices or costs, see Reportes, cancel an
 * account (forgive a debt), delete clients or products. Owner and sudo; not the supervisor.
 */
export function isOwnerRole(role) {
  return role === "SUDO" || role === "OWNER";
}

/** Only the shop owner fills in the shop's data (name, RUC). Sudo owns the platform, not the shop. */
export function canEditStore(role) {
  return role === "OWNER";
}

export { ROLE_LABELS };

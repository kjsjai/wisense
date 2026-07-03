import type { Role } from "./types";

/**
 * RBAC permission matrix — the single authority for what each role may do.
 * The API enforces this in RolesGuard; the web app uses it to hide UI.
 */
export const PERMISSIONS = {
  "dashboard.view": ["admin", "analyst", "viewer"],
  "analytics.view": ["admin", "analyst", "viewer"],
  "analytics.advanced": ["admin", "analyst"],
  "reports.view": ["admin", "analyst", "viewer"],
  "reports.create": ["admin", "analyst"],
  "reports.delete.own": ["admin", "analyst"],
  "reports.delete.any": ["admin"],
  "users.manage": ["admin"],
  "settings.manage": ["admin"],
  "audit.view": ["admin"],
  "profile.edit.own": ["admin", "analyst", "viewer"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function hasPermission(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

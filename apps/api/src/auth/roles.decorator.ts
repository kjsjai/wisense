import { SetMetadata } from "@nestjs/common";
import type { Permission } from "@wisense/shared";

export const PERMISSION_KEY = "wisense:permission";

/**
 * Declare the RBAC permission required by a route. Enforced by RolesGuard
 * against the shared PERMISSIONS matrix (@wisense/shared) — the same matrix
 * the frontend uses to hide UI, so client and server can never disagree.
 */
export const RequirePermission = (permission: Permission) =>
  SetMetadata(PERMISSION_KEY, permission);

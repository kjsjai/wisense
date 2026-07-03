import { redirect } from "react-router";
import { hasPermission, type Permission } from "@wisense/shared";
import { authStore } from "../features/auth/authStore";

/** Route loader: redirect to /login when there is no active session. */
export function requireAuth() {
  if (!authStore.isAuthenticated()) {
    return redirect("/login");
  }
  return null;
}

/**
 * Route loader factory: enforce an RBAC permission from @wisense/shared.
 * NOTE: this only hides UI — the API enforces the same matrix server-side.
 */
export function requirePermission(permission: Permission) {
  return () => {
    const user = authStore.getUser();
    if (!user) return redirect("/login");
    if (!hasPermission(user.role, permission)) return redirect("/dashboard");
    return null;
  };
}

import type { User } from "@wisense/shared";

const BASE = (import.meta.env.VITE_API_BASE_URL ?? "/api") + "/v1";

/**
 * Auth/session store — hardened model (docs/security.md §1):
 *  - Refresh token: httpOnly SameSite=Strict cookie, set/rotated by the
 *    server. JavaScript can never read it; XSS cannot exfiltrate it.
 *  - Access token: 15-minute JWT held in MEMORY ONLY (this module).
 *  - Page reload: restore() silently calls /auth/refresh — the cookie
 *    re-establishes the session before the router renders.
 * Nothing auth-related touches localStorage.
 */
let accessToken: string | null = null;
let currentUser: User | null = null;

// One-time cleanup of tokens persisted by the pre-hardening build.
for (const k of ["wisense.accessToken", "wisense.refreshToken", "wisense.user"]) {
  localStorage.removeItem(k);
}

export const authStore = {
  isAuthenticated(): boolean {
    return accessToken !== null;
  },

  getAccessToken(): string | null {
    return accessToken;
  },

  getUser(): User | null {
    return currentUser;
  },

  setSession(token: string, user: User) {
    accessToken = token;
    currentUser = user;
  },

  clear() {
    accessToken = null;
    currentUser = null;
  },

  /** Silent boot-time session restore from the refresh cookie. */
  async restore(): Promise<boolean> {
    return this.tryRefresh();
  },

  async login(email: string, password: string): Promise<User> {
    const res = await fetch(`${BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(body?.error?.message ?? "Login failed");
    }
    const data = await res.json();
    this.setSession(data.accessToken, data.user);
    return data.user as User;
  },

  async tryRefresh(): Promise<boolean> {
    try {
      const res = await fetch(`${BASE}/auth/refresh`, { method: "POST" });
      if (!res.ok) return false;
      const data = await res.json();
      this.setSession(data.accessToken, data.user);
      return true;
    } catch {
      return false;
    }
  },

  async logout(): Promise<void> {
    try {
      await fetch(`${BASE}/auth/logout`, {
        method: "POST",
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
    } finally {
      this.clear();
    }
  },
};

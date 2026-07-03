import { API_PREFIX, type ApiError } from "@wisense/shared";
import { authStore } from "../features/auth/authStore";

const BASE = (import.meta.env.VITE_API_BASE_URL ?? "/api") + "/v1";
// Keep API_PREFIX referenced so mock fixtures share the same constant.
void API_PREFIX;

export class ApiRequestError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Single fetch wrapper for the whole app. Attaches the bearer token,
 * transparently retries once after a token refresh on 401, and raises
 * typed errors from the API's error envelope.
 */
export async function api<T>(
  path: string,
  init: RequestInit = {},
  retried = false,
): Promise<T> {
  const token = authStore.getAccessToken();
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });

  if (res.status === 401 && !retried) {
    const refreshed = await authStore.tryRefresh();
    if (refreshed) return api<T>(path, init, true);
    authStore.clear();
  }

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiError | null;
    throw new ApiRequestError(
      res.status,
      body?.error.code ?? "UNKNOWN",
      body?.error.message ?? res.statusText,
    );
  }
  if (res.status === 204) return undefined as T;
  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return (await res.text()) as T; // e.g. CSV exports
  }
  return (await res.json()) as T;
}

export const get = <T>(path: string) => api<T>(path);
export const post = <T>(path: string, body?: unknown) =>
  api<T>(path, { method: "POST", body: body ? JSON.stringify(body) : undefined });
export const patch = <T>(path: string, body: unknown) =>
  api<T>(path, { method: "PATCH", body: JSON.stringify(body) });
export const put = <T>(path: string, body: unknown) =>
  api<T>(path, { method: "PUT", body: JSON.stringify(body) });
export const del = <T>(path: string) => api<T>(path, { method: "DELETE" });

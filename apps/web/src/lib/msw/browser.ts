/**
 * OPTIONAL frontend-only mock mode (VITE_API_MODE=msw).
 *
 * Default local development does NOT use this: the frontend talks to the
 * real NestJS API, which itself runs in mock data mode. MSW exists only for
 * pure UI work with the API not running (e.g., designers, Storybook-style
 * iteration).
 *
 * TODO(impl): `npm i -D msw -w apps/web`, then define handlers here using
 * the zod schemas from @wisense/shared as fixture validators, e.g.:
 *
 *   import { setupWorker } from "msw/browser";
 *   import { http, HttpResponse } from "msw";
 *   const handlers = [
 *     http.post("/api/v1/auth/login", () => HttpResponse.json({ ... })),
 *     http.get("/api/v1/analytics/summary", () => HttpResponse.json({ ... })),
 *   ];
 *   export const worker = setupWorker(...handlers);
 */
export async function startMockWorker(): Promise<void> {
  console.warn(
    "[wisense] VITE_API_MODE=msw requested, but MSW handlers are not implemented yet. " +
      "Falling back to live API mode. See src/lib/msw/browser.ts.",
  );
}

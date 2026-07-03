import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { createAppRouter } from "./app/routes";
import { initTheme } from "./lib/theme";
import "./styles/index.css";

initTheme();

// Optional frontend-only mock mode (MSW). Default is the live NestJS API,
// which itself runs in mock data mode locally. See docs/local-dev-guide.md.
async function prepare() {
  if (import.meta.env.VITE_API_MODE === "msw") {
    const { startMockWorker } = await import("./lib/msw/browser");
    await startMockWorker();
  }
  // Silent session restore: the refresh token lives in an httpOnly cookie,
  // so a page reload re-authenticates before the router evaluates guards.
  const { authStore } = await import("./features/auth/authStore");
  await authStore.restore();
}

prepare().then(() => {
  // Router creation runs the initial route's guards — must happen after
  // the silent session restore in prepare().
  const router = createAppRouter();
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
});

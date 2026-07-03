import { createBrowserRouter, Navigate } from "react-router";
import { AppLayout } from "./layout";
import { requireAuth, requirePermission } from "./guards";
import { LoginPage } from "../features/auth/LoginPage";
import { ProfilePage } from "../features/auth/ProfilePage";
import { DashboardPage } from "../features/dashboard/DashboardPage";
import { ReportsPage } from "../features/reports/ReportsPage";
import { ReportDetailPage } from "../features/reports/ReportDetailPage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { HardwarePage } from "../features/hardware/HardwarePage";
import { LiveDemoPage } from "../features/livedemo/LiveDemoPage";
import { SensingPage } from "../features/sensing/SensingPage";
import { PoseFusionPage } from "../features/fusion/PoseFusionPage";
import { ObservatoryPage } from "../features/observatory/ObservatoryPage";
import { PerformancePage } from "../features/performance/PerformancePage";
import { TrainingPage } from "../features/training/TrainingPage";
import { ArchitecturePage } from "../features/architecture/ArchitecturePage";

/**
 * Router factory — called AFTER authStore.restore() in main.tsx.
 * createBrowserRouter runs the current route's loaders immediately on
 * creation, so building it at module-import time would evaluate requireAuth
 * before the silent cookie refresh completes.
 */
export const createAppRouter = () => createBrowserRouter([
  { path: "/login", Component: LoginPage },
  {
    path: "/",
    Component: AppLayout,
    loader: requireAuth,
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      { path: "dashboard", Component: DashboardPage },
      { path: "reports", Component: ReportsPage },
      { path: "reports/:id", Component: ReportDetailPage },
      { path: "profile", Component: ProfilePage },
      // Sensing-lab modules (modeled on the WiFi DensePose reference UI).
      { path: "hardware", Component: HardwarePage },
      { path: "live-demo", Component: LiveDemoPage },
      { path: "sensing", Component: SensingPage },
      { path: "pose-fusion", Component: PoseFusionPage },
      { path: "observatory", Component: ObservatoryPage },
      { path: "performance", Component: PerformancePage },
      { path: "training", Component: TrainingPage },
      { path: "architecture", Component: ArchitecturePage },
      {
        path: "settings",
        Component: SettingsPage,
        loader: requirePermission("settings.manage"),
      },
    ],
  },
  { path: "*", element: <Navigate to="/dashboard" replace /> },
]);


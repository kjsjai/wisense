import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { hasPermission } from "@wisense/shared";
import { authStore } from "../features/auth/authStore";
import { ThemeToggle } from "../components/ThemeToggle";

const navSections = [
  {
    heading: null,
    items: [
      { to: "/dashboard", label: "Dashboard", permission: "dashboard.view" },
      { to: "/reports", label: "Reports", permission: "reports.view" },
    ],
  },
  {
    heading: "Sensing Lab",
    items: [
      { to: "/hardware", label: "Hardware", permission: "dashboard.view" },
      { to: "/live-demo", label: "Live Demo", permission: "dashboard.view" },
      { to: "/sensing", label: "Sensing", permission: "dashboard.view" },
      { to: "/pose-fusion", label: "Pose Fusion", permission: "analytics.view" },
      { to: "/observatory", label: "Observatory", permission: "analytics.view" },
      { to: "/performance", label: "Performance", permission: "analytics.view" },
      { to: "/training", label: "Training", permission: "analytics.view" },
      { to: "/architecture", label: "Architecture", permission: "dashboard.view" },
    ],
  },
  {
    heading: null,
    items: [{ to: "/settings", label: "Settings", permission: "settings.manage" }],
  },
] as const;

export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = authStore.getUser();
  const onDashboard = location.pathname === "/dashboard" || location.pathname === "/";

  function logout() {
    authStore.logout().finally(() => navigate("/login"));
  }

  return (
    <div className="flex h-full">
      <aside className="flex w-56 flex-col border-r border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-8 text-lg font-bold text-brand-600 dark:text-brand-500">
          WiSense
        </div>
        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto">
          {navSections.map((section, si) => {
            const visible = section.items.filter(
              (i) => user && hasPermission(user.role, i.permission),
            );
            if (visible.length === 0) return null;
            return (
              <div key={si} className="mb-1">
                {section.heading && (
                  <div className="mb-1 mt-3 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                    {section.heading}
                  </div>
                )}
                {visible.map((i) => (
                  <NavLink
                    key={i.to}
                    to={i.to}
                    className={({ isActive }) =>
                      `block rounded-md px-3 py-1.5 text-sm font-medium ${
                        isActive
                          ? "bg-brand-600 text-white"
                          : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                      }`
                    }
                  >
                    {i.label}
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          <NavLink to="/profile" className="text-sm text-slate-500 hover:underline">
            {user?.name ?? "Profile"}
          </NavLink>
          <ThemeToggle />
        </div>
        <button
          onClick={logout}
          className="mt-3 rounded-md border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700"
        >
          Sign out
        </button>
      </aside>
      <main className="flex-1 overflow-y-auto p-6">
        {!onDashboard && (
          <Link
            to="/dashboard"
            className="mb-4 inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 hover:border-brand-600 hover:text-brand-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
          >
            <span aria-hidden>←</span> Back to Dashboard
          </Link>
        )}
        <Outlet />
      </main>
    </div>
  );
}

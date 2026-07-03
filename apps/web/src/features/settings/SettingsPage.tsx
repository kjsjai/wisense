/**
 * Admin-only settings: user management, role assignment, system config.
 * Route is guarded by requirePermission("settings.manage"); the API
 * enforces the same permission server-side regardless.
 *
 * TODO(impl):
 *  - Users table: GET /users, create/edit/disable via POST/PATCH /users
 *  - Role assignment dropdown per user (PATCH /users/:id { role })
 *  - System configuration form: GET/PUT /settings/config
 *  - Audit log viewer: GET /settings/audit-log
 */
import { WifiProvisioningPanel } from "./WifiProvisioningPanel";
import { UserManagementPanel } from "./UserManagementPanel";
import { SystemConfigPanel } from "./SystemConfigPanel";

export function SettingsPage() {
  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Settings</h1>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <UserManagementPanel />
          <WifiProvisioningPanel />
        </div>
        <SystemConfigPanel />
      </div>
    </div>
  );
}

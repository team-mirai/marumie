import "server-only";
import { redirect } from "next/navigation";
import { loadAdminTargets } from "@/server/contexts/shared/presentation/loaders/load-admin-targets";
import AuthShell from "@/client/components/layout/AuthShell";
import { NoRoleNotice } from "@/client/components/layout/NoRoleNotice";
import { UserRoleModel } from "@/server/contexts/auth/domain/models/user-role";
import { logout } from "@/server/contexts/auth/presentation/actions/logout";
import { getCurrentUser } from "@/server/contexts/auth/presentation/loaders/load-current-user";
import { isSyncImportAvailable } from "@/server/contexts/shared/presentation/loaders/read-sync-import-environment";

export const dynamic = "force-dynamic";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  if (UserRoleModel.hasNoRole(user.roles)) {
    return <NoRoleNotice userEmail={user.email} logoutAction={logout} />;
  }

  const { choiceGroups, currentChoice, currentTarget, cookieName } = await loadAdminTargets();

  return (
    <AuthShell
      logoutAction={logout}
      userRoles={user.roles}
      userEmail={user.email}
      syncImportEnabled={isSyncImportAvailable()}
      choiceGroups={choiceGroups}
      currentChoice={currentChoice}
      currentTarget={currentTarget}
      syncKey={cookieName}
    >
      {children}
    </AuthShell>
  );
}

import "server-only";
import { redirect } from "next/navigation";
import { PageHeader } from "@/client/components/layout/PageHeader";
import { ChangeTargetButton } from "@/client/components/layout/TargetSelector";
import { UserRoleModel } from "@/server/contexts/auth/domain/models/user-role";
import { getCurrentUser } from "@/server/contexts/auth/presentation/loaders/load-current-user";
import { landingScreenOf } from "@/server/contexts/shared/domain/models/admin-target-destination";
import { loadAdminTargets } from "@/server/contexts/shared/presentation/loaders/load-admin-targets";

export default async function Home() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (UserRoleModel.hasNoRole(user.roles)) return null;

  const { currentTarget } = await loadAdminTargets();
  const landingScreen = landingScreenOf(user.roles, currentTarget);
  if (landingScreen !== null) redirect(landingScreen);

  return (
    <div>
      <PageHeader label="Select" title="対象を選んでください" />
      <div className="space-y-3 rounded-lg border border-border bg-card p-6">
        <p className="text-sm text-muted-foreground">
          帳簿を開く議員室か政治団体を選んでください。サイドバー上部からいつでも切り替えられます。
        </p>
        <ChangeTargetButton />
      </div>
    </div>
  );
}

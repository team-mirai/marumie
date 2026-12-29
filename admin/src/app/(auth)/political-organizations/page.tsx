import "server-only";

import Link from "next/link";
import { Plus } from "@phosphor-icons/react/dist/ssr";
import { PageHeader } from "@/client/components/layout/PageHeader";
import { DeletePoliticalOrganizationButton } from "@/client/components/political-organizations/DeletePoliticalOrganizationButton";
import { TargetTable } from "@/client/components/targets/TargetTable";
import { Button } from "@/client/components/ui";
import { loadAllUsers } from "@/server/contexts/auth/presentation/loaders/load-all-users";
import { requireRolePage } from "@/server/contexts/auth/presentation/loaders/require-role-page";
import { assignedEditorEmails } from "@/server/contexts/shared/domain/models/admin-target-choice";
import { loadAdminTargets } from "@/server/contexts/shared/presentation/loaders/load-admin-targets";

export default async function PoliticalOrganizationsPage() {
  await requireRolePage("admin");
  const [{ choices }, users] = await Promise.all([loadAdminTargets(), loadAllUsers()]);
  const rows = choices
    .filter(({ kind }) => kind === "political-organization")
    .map((choice) => ({
      choice,
      editorEmails: assignedEditorEmails(choice, users),
      deleteButton: (
        <DeletePoliticalOrganizationButton orgId={BigInt(choice.ownerId)} orgName={choice.name} />
      ),
    }));

  return (
    <div>
      <PageHeader
        label="Organizations"
        title="政治団体"
        description="政治資金の帳簿を持つ政治団体の追加・編集・削除"
        actions={
          <Button asChild>
            <Link href="/political-organizations/new">
              <Plus />
              政治団体を追加
            </Link>
          </Button>
        }
      />
      {rows.length === 0 ? (
        <p className="text-muted-foreground">政治団体が登録されていません</p>
      ) : (
        <TargetTable label="政治団体" nameLabel="名称" rows={rows} />
      )}
    </div>
  );
}

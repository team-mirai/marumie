import "server-only";
import Link from "next/link";
import { Plus } from "@phosphor-icons/react/dist/ssr";
import { PageHeader } from "@/client/components/layout/PageHeader";
import { DeletePoliticianButton } from "@/client/components/politicians/DeletePoliticianButton";
import { ResearchFundPublicationText } from "@/client/components/politicians/ResearchFundPublicationText";
import { TargetTable } from "@/client/components/targets/TargetTable";
import { Button } from "@/client/components/ui";
import { loadAllUsers } from "@/server/contexts/auth/presentation/loaders/load-all-users";
import { requireRolePage } from "@/server/contexts/auth/presentation/loaders/require-role-page";
import { assignedEditorEmails } from "@/server/contexts/shared/domain/models/admin-target-choice";
import { loadAdminTargets } from "@/server/contexts/shared/presentation/loaders/load-admin-targets";
import { loadPoliticians } from "@/server/contexts/shared/presentation/loaders/load-politicians";

export default async function PoliticiansPage() {
  await requireRolePage("admin");
  const [politicians, { choices }, users] = await Promise.all([
    loadPoliticians(),
    loadAdminTargets(),
    loadAllUsers(),
  ]);
  const politiciansById = new Map(politicians.map((politician) => [politician.id, politician]));
  const rows = choices
    .filter(({ kind }) => kind === "research-fund")
    .map((choice) => {
      const politician = politiciansById.get(choice.ownerId);
      return {
        choice,
        editorEmails: assignedEditorEmails(choice, users),
        publication: politician && (
          <ResearchFundPublicationText
            isResearchFundPublic={politician.isResearchFundPublic}
            researchFundComingSoonNote={politician.researchFundComingSoonNote}
          />
        ),
        deleteButton: <DeletePoliticianButton id={choice.ownerId} name={choice.name} />,
      };
    });

  return (
    <div>
      <PageHeader
        label="Offices"
        title="議員室"
        description="調査研究費の帳簿を持つ議員室の追加・編集・削除"
        actions={
          <Button asChild>
            <Link href="/politicians/new">
              <Plus />
              議員室を追加
            </Link>
          </Button>
        }
      />
      {rows.length === 0 ? (
        <p className="text-muted-foreground">議員室が登録されていません</p>
      ) : (
        <TargetTable label="議員室" nameLabel="議員" rows={rows} showPublication />
      )}
    </div>
  );
}

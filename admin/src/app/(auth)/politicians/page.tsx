import "server-only";
import Link from "next/link";
import { Plus } from "@phosphor-icons/react/dist/ssr";
import { PageHeader } from "@/client/components/layout/PageHeader";
import { DeletePoliticianButton } from "@/client/components/politicians/DeletePoliticianButton";
import { DocumentMaskingRegeneration } from "@/client/components/politicians/DocumentMaskingRegeneration";
import { ResearchFundPublicationBadge } from "@/client/components/politicians/ResearchFundPublicationBadge";
import { TargetTable } from "@/client/components/targets/TargetTable";
import { Button } from "@/client/components/ui";
import { loadAllUsers } from "@/server/contexts/auth/presentation/loaders/load-all-users";
import { requireRolePage } from "@/server/contexts/auth/presentation/loaders/require-role-page";
import { loadDocumentMaskingRegenerationProgress } from "@/server/contexts/research-fund/presentation/loaders/load-document-masking";
import { assignedEditorEmails } from "@/server/contexts/shared/domain/models/admin-target-choice";
import { loadAdminTargets } from "@/server/contexts/shared/presentation/loaders/load-admin-targets";
import { loadPoliticians } from "@/server/contexts/shared/presentation/loaders/load-politicians";

export default async function PoliticiansPage() {
  await requireRolePage("admin");
  const [politicians, { choices }, users, maskingProgress] = await Promise.all([
    loadPoliticians(),
    loadAdminTargets(),
    loadAllUsers(),
    loadDocumentMaskingRegenerationProgress(),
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
          <ResearchFundPublicationBadge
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
        description="管理者は、担当でなくてもすべての議員室を編集できます。"
        actions={
          <Button asChild>
            <Link href="/politicians/new">
              <Plus />
              議員室を追加
            </Link>
          </Button>
        }
      />
      <DocumentMaskingRegeneration progress={maskingProgress} />
      {rows.length === 0 ? (
        <p className="text-muted-foreground">議員室が登録されていません</p>
      ) : (
        <TargetTable label="議員室" rows={rows} showPublication />
      )}
    </div>
  );
}

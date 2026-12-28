import "server-only";
import { notFound } from "next/navigation";
import { ReadOnlyNotice } from "@/client/components/common/ReadOnlyNotice";
import { PageHeader } from "@/client/components/layout/PageHeader";
import { PoliticianForm } from "@/client/components/politicians/PoliticianForm";
import { ResearchFundPublication } from "@/client/components/politicians/ResearchFundPublication";
import { PhotoField } from "@/client/components/common/PhotoField";
import { Card, CardContent } from "@/client/components/ui";
import {
  loadPoliticianPhotoUrl,
  loadPoliticianWithResearchFundPageUrl,
} from "@/server/contexts/shared/presentation/loaders/load-politicians";
import {
  deletePoliticianPhoto,
  uploadPoliticianPhoto,
} from "@/server/contexts/shared/presentation/actions/manage-politician";
import { loadPoliticalOrganizationsData } from "@/server/contexts/shared/presentation/loaders/load-political-organizations-data";
import { UserRoleModel } from "@/server/contexts/auth/domain/models/user-role";
import { requireRolePage } from "@/server/contexts/auth/presentation/loaders/require-role-page";
import { loadResearchFundWritePermission } from "@/server/contexts/auth/presentation/loaders/require-research-fund-writer";

export default async function EditPoliticianPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRolePage("research_fund");
  const { id } = await params;
  const isAdmin = UserRoleModel.isAdmin(user.roles);
  const [canWriteFor, politician, organizations] = await Promise.all([
    loadResearchFundWritePermission(),
    loadPoliticianWithResearchFundPageUrl(id),
    isAdmin ? loadPoliticalOrganizationsData() : Promise.resolve([]),
  ]);
  if (!politician) notFound();
  const readOnly = !canWriteFor(id);
  const photoUrl = await loadPoliticianPhotoUrl(politician.photoPath);
  return (
    <div>
      {readOnly && <ReadOnlyNotice scope="議員室" />}
      <PageHeader
        label="Politicians"
        title={
          isAdmin
            ? `${politician.name} を編集`
            : `${politician.name} のプロフィール${readOnly ? "" : "を編集"}`
        }
      />
      <Card className="mb-6">
        <CardContent>
          <ResearchFundPublication
            id={politician.id}
            isResearchFundPublic={politician.isResearchFundPublic}
            researchFundComingSoonNote={politician.researchFundComingSoonNote}
            pageUrl={politician.researchFundPageUrl}
            canManage={isAdmin}
          />
        </CardContent>
      </Card>
      <fieldset disabled={readOnly} className="contents">
        <PhotoField
          label="顔写真（任意・公開サイトに表示）"
          photoUrl={photoUrl}
          hasPhoto={politician.photoPath !== null}
          upload={uploadPoliticianPhoto.bind(null, politician.id)}
          remove={deletePoliticianPhoto.bind(null, politician.id)}
        />
        <PoliticianForm
          politician={politician}
          organizations={organizations.map(({ id, displayName }) => ({ id, displayName }))}
          profileOnly={!isAdmin}
        />
      </fieldset>
    </div>
  );
}

import "server-only";

import { ReadOnlyNotice } from "@/client/components/common/ReadOnlyNotice";
import Link from "next/link";
import { PoliticalOrganizationForm } from "@/client/components/political-organizations/PoliticalOrganizationForm";
import { PhotoField } from "@/client/components/common/PhotoField";
import { PageHeader } from "@/client/components/layout/PageHeader";
import { BackLink } from "@/client/components/layout/BackLink";
import { Button } from "@/client/components/ui";
import {
  loadPoliticalOrganizationData,
  loadPoliticalOrganizationPhotoUrl,
} from "@/server/contexts/shared/presentation/loaders/load-political-organization-data";
import {
  deletePoliticalOrganizationPhoto,
  uploadPoliticalOrganizationPhoto,
} from "@/server/contexts/shared/presentation/actions/manage-political-organization-photo";
import { updatePoliticalOrganization } from "@/server/contexts/shared/presentation/actions/update-political-organization";
import type { UpdatePoliticalOrganizationData } from "@/server/contexts/shared/presentation/actions/update-political-organization";
import {
  loadPoliticalFundWritePermission,
  requirePoliticalFundWriter,
} from "@/server/contexts/auth/presentation/loaders/require-political-fund-writer";
import { requireRolePage } from "@/server/contexts/auth/presentation/loaders/require-role-page";

interface EditPoliticalOrganizationPageProps {
  params: Promise<{ orgId: string }>;
}

export default async function EditPoliticalOrganizationPage({
  params,
}: EditPoliticalOrganizationPageProps) {
  await requireRolePage("political_fund");
  const { orgId } = await params;

  let organization;
  try {
    organization = await loadPoliticalOrganizationData(orgId);
  } catch (error) {
    return (
      <div className="rounded-lg border border-border bg-card p-10 text-center text-sm text-destructive">
        {error instanceof Error ? error.message : "政治団体の取得に失敗しました"}
      </div>
    );
  }

  const readOnly = !(await loadPoliticalFundWritePermission())(orgId);
  const photoUrl = await loadPoliticalOrganizationPhotoUrl(organization.photoPath);

  const handleSubmit = async (formData: UpdatePoliticalOrganizationData) => {
    "use server";
    await requirePoliticalFundWriter(orgId);
    return await updatePoliticalOrganization(orgId, formData);
  };

  return (
    <div>
      <BackLink href="/political-organizations">政治団体一覧に戻る</BackLink>

      {readOnly && <ReadOnlyNotice scope="政治団体" />}

      <PageHeader label="Organizations" title={`「${organization.displayName}」を編集`} />

      <fieldset disabled={readOnly} className="contents">
        <PhotoField
          label="代表者の顔写真（任意・公開サイトに表示）"
          photoUrl={photoUrl}
          hasPhoto={organization.photoPath !== null}
          upload={uploadPoliticalOrganizationPhoto.bind(null, orgId)}
          remove={deletePoliticalOrganizationPhoto.bind(null, orgId)}
        />
      </fieldset>

      <div className="space-y-4">
        <fieldset disabled={readOnly} className="contents">
          <PoliticalOrganizationForm
            initialData={{
              displayName: organization.displayName,
              orgName: organization.orgName || "",
              slug: organization.slug,
              description: organization.description || "",
              websiteUrl: organization.websiteUrl || "",
              snsUrls: organization.snsUrls,
            }}
            onSubmit={handleSubmit}
            submitButtonText="更新"
            withLinks
          />
        </fieldset>

        <div className="rounded-lg border border-border bg-card p-6">
          <h2 className="mb-3 text-base font-bold text-foreground">関連機能</h2>
          <div className="flex gap-3">
            <Button variant="outline" asChild>
              <Link href={`/political-organizations/${orgId}/report-profile`}>
                報告書プロフィール
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

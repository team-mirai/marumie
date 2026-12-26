import "server-only";

import { ReadOnlyNotice } from "@/client/components/common/ReadOnlyNotice";
import { loadCurrentOrganizationTarget } from "@/server/contexts/shared/presentation/loaders/load-current-organization-target";
import { previewDonorCsv } from "@/server/contexts/report/presentation/actions/preview-donor-csv";
import { importDonorCsv } from "@/server/contexts/report/presentation/actions/import-donor-csv";
import DonorCsvImportClient from "@/client/components/donor-csv-import/DonorCsvImportClient";
import { PageHeader } from "@/client/components/layout/PageHeader";
import { CurrentTargetBar } from "@/client/components/layout/CurrentTargetBar";
import { TargetRequiredNotice } from "@/client/components/layout/TargetRequiredNotice";
import { loadPoliticalFundWritePermission } from "@/server/contexts/auth/presentation/loaders/require-political-fund-writer";
import { requireRolePage } from "@/server/contexts/auth/presentation/loaders/require-role-page";

export default async function ImportDonorsPage() {
  await requireRolePage("political_fund");
  const target = await loadCurrentOrganizationTarget();

  if (!target) {
    return <TargetRequiredNotice label="Donor Import" title="寄付者一括インポート" />;
  }
  const readOnly = !(await loadPoliticalFundWritePermission())(target.organizationId);

  return (
    <div>
      {readOnly && <ReadOnlyNotice scope="政治団体" />}
      <PageHeader label="Donor Import" title="寄付者一括インポート" />
      <CurrentTargetBar target={target} note="の取引に寄付者を紐づけます" />
      <DonorCsvImportClient
        readOnly={readOnly}
        key={target.organizationId}
        politicalOrganizationId={target.organizationId}
        financialYear={target.year}
        previewAction={previewDonorCsv}
        importAction={importDonorCsv}
      />
    </div>
  );
}

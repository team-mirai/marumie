import "server-only";

import { ReadOnlyNotice } from "@/client/components/common/ReadOnlyNotice";
import { BulkDeleteTransactionsClient } from "@/client/components/transactions/BulkDeleteTransactionsClient";
import { TargetRequiredNotice } from "@/client/components/layout/TargetRequiredNotice";
import { loadCurrentOrganizationTarget } from "@/server/contexts/shared/presentation/loaders/load-current-organization-target";
import { loadPoliticalFundWritePermission } from "@/server/contexts/auth/presentation/loaders/require-political-fund-writer";
import { requireRolePage } from "@/server/contexts/auth/presentation/loaders/require-role-page";

export default async function BulkDeleteTransactionsPage() {
  await requireRolePage("political_fund");
  const target = await loadCurrentOrganizationTarget();

  if (!target) {
    return <TargetRequiredNotice label="Bulk Delete" title="取引一括削除" />;
  }
  const readOnly = !(await loadPoliticalFundWritePermission())(target.organizationId);

  // why: React は key が同じだと state を持ち越すので、前の年度の検索結果が削除対象に残る
  return (
    <>
      {readOnly && <ReadOnlyNotice scope="政治団体" />}
      <BulkDeleteTransactionsClient
        readOnly={readOnly}
        key={`${target.organizationId}-${target.year}`}
        target={target}
      />
    </>
  );
}

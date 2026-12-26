import "server-only";

import { ReadOnlyNotice } from "@/client/components/common/ReadOnlyNotice";
import { TransactionsClient } from "@/client/components/transactions/TransactionsClient";
import { TargetRequiredNotice } from "@/client/components/layout/TargetRequiredNotice";
import { loadCurrentOrganizationTarget } from "@/server/contexts/shared/presentation/loaders/load-current-organization-target";
import { loadPoliticalFundWritePermission } from "@/server/contexts/auth/presentation/loaders/require-political-fund-writer";
import { requireRolePage } from "@/server/contexts/auth/presentation/loaders/require-role-page";

export default async function TransactionsPage() {
  await requireRolePage("political_fund");
  const target = await loadCurrentOrganizationTarget();

  if (!target) {
    return <TargetRequiredNotice label="Transactions" title="取引一覧" />;
  }
  const readOnly = !(await loadPoliticalFundWritePermission())(target.organizationId);

  return (
    <>
      {readOnly && <ReadOnlyNotice scope="政治団体" />}
      <TransactionsClient
        readOnly={readOnly}
        key={`${target.organizationId}:${target.year}`}
        target={target}
      />
    </>
  );
}

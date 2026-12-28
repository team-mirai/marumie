import "server-only";

import { ReadOnlyNotice } from "@/client/components/common/ReadOnlyNotice";
import Link from "next/link";
import { loadCurrentOrganizationTarget } from "@/server/contexts/shared/presentation/loaders/load-current-organization-target";
import { loadReportPreviewData } from "@/server/contexts/report/presentation/loaders/report-preview-loader";
import type { ReportPreviewData } from "@/server/contexts/report/presentation/loaders/report-preview-loader";
import { ReportAmountLimitError } from "@/server/contexts/report/domain/errors/report-amount-limit-error";
import { ExportReportPreview } from "@/client/components/export-report/ExportReportPreview";
import { DownloadButton } from "@/client/components/export-report/DownloadButton";
import { PageHeader } from "@/client/components/layout/PageHeader";
import { CurrentTargetBar } from "@/client/components/layout/CurrentTargetBar";
import { TargetRequiredNotice } from "@/client/components/layout/TargetRequiredNotice";
import { loadPoliticalFundWritePermission } from "@/server/contexts/auth/presentation/loaders/require-political-fund-writer";
import { requireRolePage } from "@/server/contexts/auth/presentation/loaders/require-role-page";

export default async function ExportReportPage() {
  await requireRolePage("political_fund");
  const target = await loadCurrentOrganizationTarget();

  if (!target) {
    return <TargetRequiredNotice label="Report Export" title="報告書エクスポート" />;
  }
  const readOnly = !(await loadPoliticalFundWritePermission())(target.organizationId);

  const { organizationId, year: financialYear } = target;

  let previewData: ReportPreviewData | null = null;
  let errorMessage: string | null = null;
  let isProfileMissing = false;
  let isAmountLimitExceeded = false;

  try {
    previewData = await loadReportPreviewData(organizationId, financialYear);
  } catch (error) {
    if (error instanceof Error && error.message.includes("Profile not found")) {
      isProfileMissing = true;
      errorMessage = `${financialYear}年の報告書プロフィールが登録されていません。先にプロフィールを登録してください。`;
    } else {
      isAmountLimitExceeded = error instanceof ReportAmountLimitError;
      errorMessage = error instanceof Error ? error.message : "不明なエラーが発生しました";
    }
  }

  const profileHref = `/political-organizations/${organizationId}/report-profile?year=${financialYear}`;

  return (
    <div>
      {readOnly && <ReadOnlyNotice scope="政治団体" />}
      <PageHeader
        label="Report Export"
        title="報告書エクスポート"
        description="政治資金報告書をエクスポートします"
      />

      <CurrentTargetBar target={target} note="の報告書を出力します" />

      <div className="rounded-lg border border-border bg-card p-6">
        {previewData && (
          <div className="mb-6 flex justify-end">
            <DownloadButton
              politicalOrganizationId={organizationId}
              financialYear={financialYear}
            />
          </div>
        )}

        {errorMessage ? (
          isProfileMissing ? (
            <div className="rounded-lg border border-primary-active bg-accent p-3 text-sm text-accent-foreground">
              {errorMessage}
              <Link
                href={profileHref}
                className="ml-2 font-bold underline hover:text-primary-hover"
              >
                プロフィール登録ページへ
              </Link>
            </div>
          ) : (
            <div className="rounded-lg border border-destructive bg-destructive-hover p-3 text-sm text-destructive">
              {errorMessage}
              {isAmountLimitExceeded && (
                <Link href={profileHref} className="ml-2 font-bold underline">
                  報告書プロフィールを確認する
                </Link>
              )}
            </div>
          )
        ) : previewData ? (
          <ExportReportPreview
            xml={previewData.xml}
            reportData={previewData.reportData}
            summaryData={previewData.summaryData}
          />
        ) : null}
      </div>
    </div>
  );
}

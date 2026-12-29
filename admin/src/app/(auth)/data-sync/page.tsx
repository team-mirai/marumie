import "server-only";

import { LockSimple } from "@phosphor-icons/react/dist/ssr";
import { requireRolePage } from "@/server/contexts/auth/presentation/loaders/require-role-page";
import { previewSyncImport } from "@/server/contexts/data-import/presentation/actions/preview-sync-import";
import { runSyncImport } from "@/server/contexts/data-import/presentation/actions/run-sync-import";
import { previewResearchFundSyncImport } from "@/server/contexts/research-fund/presentation/actions/preview-research-fund-sync-import";
import { runResearchFundSyncImport } from "@/server/contexts/research-fund/presentation/actions/run-research-fund-sync-import";
import { prepareSyncImportUpload } from "@/server/contexts/shared/presentation/actions/prepare-sync-import-upload";
import { loadPoliticalOrganizationsData } from "@/server/contexts/shared/presentation/loaders/load-political-organizations-data";
import { loadPoliticians } from "@/server/contexts/shared/presentation/loaders/load-politicians";
import { readSyncImportUnavailableReason } from "@/server/contexts/shared/presentation/loaders/read-sync-import-environment";
import { DataSyncKindField, DataSyncTabs } from "@/client/components/data-sync/DataSyncTabs";
import { PageHeader } from "@/client/components/layout/PageHeader";
import { OrganizationSyncExportForm } from "@/client/components/sync-export/OrganizationSyncExportForm";
import { ResearchFundSyncExportForm } from "@/client/components/sync-export/ResearchFundSyncExportForm";
import { ResearchFundSyncImportClient } from "@/client/components/sync-import/ResearchFundSyncImportClient";
import { SyncImportClient } from "@/client/components/sync-import/SyncImportClient";
import { type DataSyncView, parseDataSyncView } from "@/client/lib/data-sync-view";

// why: Vercel の関数は既定の実行時間を超えると打ち切られる
export const maxDuration = 300;

interface DataSyncPageProps {
  searchParams: Promise<{ direction?: string | string[]; kind?: string | string[] }>;
}

async function ResearchFundExport() {
  const politicians = await loadPoliticians();
  return (
    <ResearchFundSyncExportForm
      politicians={politicians.map(({ id, name, slug }) => ({ id, name, slug }))}
    />
  );
}

async function PoliticalFundExport() {
  const organizations = await loadPoliticalOrganizationsData();
  return (
    <OrganizationSyncExportForm
      organizations={organizations.map(({ id, displayName, slug }) => ({ id, displayName, slug }))}
    />
  );
}

function ResearchFundImportNotes() {
  return (
    <div className="space-y-1 text-xs text-muted-foreground">
      <p>
        調研費の書き出しのJSONを取り込み、ファイルに入っている議員室の調研費データを丸ごと置き換えます。
      </p>
      <p>
        同じ slug
        の議員がこの環境にいなければ、ファイルのプロフィール（顔写真なし）で議員を作ります。所属履歴は、この環境に同じ
        slug の政治団体があるものだけ作ります。
      </p>
      <p>
        書類はファイルに含まれないため、取り込んだ仕訳は「書類なし」になります。置き換えで消える書類のストレージ上のファイルは削除しません。
      </p>
    </div>
  );
}

function PoliticalFundImportNotes() {
  return (
    <p className="text-xs text-muted-foreground">
      政治資金の書き出しのJSONを取り込み、政治団体1件分の政治資金データを丸ごと置き換えます。
    </p>
  );
}

function DataSyncContent({ direction, kind }: DataSyncView) {
  const isResearchFund = kind === "research-fund";

  if (direction === "export")
    return (
      <div className="max-w-2xl space-y-5 rounded-lg border border-border bg-card p-6">
        <DataSyncKindField />
        {isResearchFund ? <ResearchFundExport /> : <PoliticalFundExport />}
      </div>
    );

  const unavailableReason = readSyncImportUnavailableReason();
  if (unavailableReason !== null)
    return (
      <div className="flex max-w-2xl items-center gap-3 rounded-lg border border-border bg-card p-6 text-sm">
        <LockSimple aria-hidden className="size-5 shrink-0" />
        {unavailableReason}
      </div>
    );

  return (
    <div className="max-w-2xl space-y-6">
      <div className="space-y-5 rounded-lg border border-border bg-card p-6">
        <DataSyncKindField />
        {isResearchFund ? <ResearchFundImportNotes /> : <PoliticalFundImportNotes />}
      </div>
      {isResearchFund ? (
        <ResearchFundSyncImportClient
          prepareUploadAction={prepareSyncImportUpload}
          previewAction={previewResearchFundSyncImport}
          importAction={runResearchFundSyncImport}
        />
      ) : (
        <SyncImportClient
          prepareUploadAction={prepareSyncImportUpload}
          previewAction={previewSyncImport}
          importAction={runSyncImport}
        />
      )}
    </div>
  );
}

export default async function DataSyncPage({ searchParams }: DataSyncPageProps) {
  await requireRolePage("admin");

  const view = parseDataSyncView(await searchParams);

  return (
    <div>
      <PageHeader
        label="Sync"
        title="環境間の同期"
        description="本番などのデータを、別の環境へ移すための書き出しと取り込み"
      />
      <DataSyncTabs view={view}>
        <DataSyncContent {...view} />
      </DataSyncTabs>
    </div>
  );
}

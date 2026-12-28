import "server-only";

import type { ReactNode } from "react";
import { requireRolePage } from "@/server/contexts/auth/presentation/loaders/require-role-page";
import { previewSyncImport } from "@/server/contexts/data-import/presentation/actions/preview-sync-import";
import { runSyncImport } from "@/server/contexts/data-import/presentation/actions/run-sync-import";
import { previewResearchFundSyncImport } from "@/server/contexts/research-fund/presentation/actions/preview-research-fund-sync-import";
import { runResearchFundSyncImport } from "@/server/contexts/research-fund/presentation/actions/run-research-fund-sync-import";
import { SYNC_IMPORT_UNAVAILABLE_REASON } from "@/server/contexts/shared/domain/services/sync-import-availability";
import { prepareSyncImportUpload } from "@/server/contexts/shared/presentation/actions/prepare-sync-import-upload";
import { loadPoliticalOrganizationsData } from "@/server/contexts/shared/presentation/loaders/load-political-organizations-data";
import { loadPoliticians } from "@/server/contexts/shared/presentation/loaders/load-politicians";
import { isSyncImportAvailable } from "@/server/contexts/shared/presentation/loaders/read-sync-import-environment";
import { DataSyncTabs } from "@/client/components/data-sync/DataSyncTabs";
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

function Card({ children }: { children: ReactNode }) {
  return <div className="space-y-4 rounded-lg border border-border bg-card p-6">{children}</div>;
}

function Notes({ children }: { children: ReactNode }) {
  return <div className="space-y-1 text-sm text-muted-foreground">{children}</div>;
}

async function ResearchFundExport() {
  const politicians = await loadPoliticians();
  return (
    <Card>
      <Notes>
        <p>
          選んだ議員室の調研費データを、環境間で復元できるJSONファイルとしてまとめて書き出します。
        </p>
        <p>
          議員のプロフィール（顔写真を除く）・政治団体の所属履歴・帳簿・支払先・仕訳・支出群・読み取りプロンプトを、年度を問わず議員室ごとに書き出します。
        </p>
        <p>
          領収書などの書類は含めず、仕訳は「書類なし」として書き出します。ファイルにはDBのIDやユーザーへの参照を含めず、議員slug・年度・仕訳のハッシュなどの自然キーだけで表現します。
        </p>
      </Notes>
      <ResearchFundSyncExportForm
        politicians={politicians.map(({ id, name, slug }) => ({ id, name, slug }))}
      />
    </Card>
  );
}

async function PoliticalFundExport() {
  const organizations = await loadPoliticalOrganizationsData();
  return (
    <Card>
      <Notes>
        <p>選んだ政治団体の政治資金データを、環境間で復元できるJSONファイルとして書き出します。</p>
        <p>
          取引（取引先・寄付者を含む）・残高・報告書プロフィールを、年度を問わず団体1件分まとめて書き出します。
        </p>
        <p>
          ファイルにはDBのIDを含めず、団体slug・取引番号・取引先名などの自然キーだけで表現するため、別環境への取り込みに利用できる形式です。
        </p>
      </Notes>
      <OrganizationSyncExportForm
        organizations={organizations.map(({ id, displayName, slug }) => ({
          id,
          displayName,
          slug,
        }))}
      />
    </Card>
  );
}

function ResearchFundImport() {
  return (
    <>
      <div className="mb-6 space-y-1 text-sm text-muted-foreground">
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
      <ResearchFundSyncImportClient
        prepareUploadAction={prepareSyncImportUpload}
        previewAction={previewResearchFundSyncImport}
        importAction={runResearchFundSyncImport}
      />
    </>
  );
}

function PoliticalFundImport() {
  return (
    <>
      <p className="mb-6 text-sm text-muted-foreground">
        政治資金の書き出しのJSONを取り込み、政治団体1件分の政治資金データを丸ごと置き換えます。
      </p>
      <SyncImportClient
        prepareUploadAction={prepareSyncImportUpload}
        previewAction={previewSyncImport}
        importAction={runSyncImport}
      />
    </>
  );
}

function DataSyncContent({ direction, kind }: DataSyncView) {
  if (direction === "export")
    return kind === "research-fund" ? <ResearchFundExport /> : <PoliticalFundExport />;

  if (!isSyncImportAvailable())
    return (
      <div className="rounded-lg border border-border bg-card p-6 text-sm">
        {SYNC_IMPORT_UNAVAILABLE_REASON}
      </div>
    );

  return kind === "research-fund" ? <ResearchFundImport /> : <PoliticalFundImport />;
}

export default async function DataSyncPage({ searchParams }: DataSyncPageProps) {
  await requireRolePage("admin");

  const view = parseDataSyncView(await searchParams);

  return (
    <div>
      <PageHeader
        label="Data Sync"
        title="環境間の同期"
        description="データを環境間で復元できるJSONファイルとして書き出し、別の環境で取り込みます"
      />
      <DataSyncTabs view={view} />
      <DataSyncContent {...view} />
    </div>
  );
}

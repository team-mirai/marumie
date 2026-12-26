import "server-only";

import { requireRolePage } from "@/server/contexts/auth/presentation/loaders/require-role-page";
import { prepareSyncImportUpload } from "@/server/contexts/shared/presentation/actions/prepare-sync-import-upload";
import { previewSyncImport } from "@/server/contexts/data-import/presentation/actions/preview-sync-import";
import { runSyncImport } from "@/server/contexts/data-import/presentation/actions/run-sync-import";
import { isSyncImportAvailable } from "@/server/contexts/shared/presentation/loaders/read-sync-import-environment";
import { PageHeader } from "@/client/components/layout/PageHeader";
import { SyncImportClient } from "@/client/components/sync-import/SyncImportClient";

// why: Vercel の関数は既定の実行時間を超えると打ち切られる
export const maxDuration = 300;

const LABEL = "Sync Import";
const TITLE = "同期用インポート";

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <PageHeader label={LABEL} title={TITLE} />
      <div className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">
        {children}
      </div>
    </div>
  );
}

export default async function SyncImportPage() {
  await requireRolePage("admin");

  if (!isSyncImportAvailable()) {
    return <Notice>この環境では同期用データの取り込みは利用できません。</Notice>;
  }

  return (
    <div>
      <PageHeader
        label={LABEL}
        title={TITLE}
        description="同期用エクスポートのJSONを取り込み、政治団体1件分の政治資金データを丸ごと置き換えます"
      />

      <SyncImportClient
        prepareUploadAction={prepareSyncImportUpload}
        previewAction={previewSyncImport}
        importAction={runSyncImport}
      />
    </div>
  );
}

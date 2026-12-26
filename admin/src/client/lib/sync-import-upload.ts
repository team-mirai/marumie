import { validateSyncImportFileSize } from "@/server/contexts/shared/domain/models/sync-import-file";
import type { PrepareSyncImportUploadResponse } from "@/server/contexts/shared/presentation/actions/prepare-sync-import-upload";

// why: Next.js は、関数が実行時間やメモリの上限で打ち切られて Server Action の応答がエラーページになると、この汎用メッセージを投げる
export function toUnexpectedErrorMessage(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : "";
  if (!message || message.includes("An unexpected response was received from the server")) {
    return `${fallback}。サーバーから応答がありませんでした（処理時間やメモリの上限を超えた可能性があります）`;
  }
  return `${fallback}: ${message}`;
}

async function describeUploadFailure(response: Response): Promise<string> {
  const body = await response.text().catch(() => "");
  try {
    const parsed = JSON.parse(body) as { message?: unknown };
    if (typeof parsed.message === "string") return `${response.status}: ${parsed.message}`;
  } catch {}
  return String(response.status);
}

type UploadSyncImportFileResult = { ok: true; storageKey: string } | { ok: false; error: string };

// why: Vercel の関数はリクエストボディが 4.5MB までなので、署名付き URL でストレージへ直接置く
export async function uploadSyncImportFile(
  file: File,
  prepareUploadAction: (data: { fileSize: number }) => Promise<PrepareSyncImportUploadResponse>,
): Promise<UploadSyncImportFileResult> {
  const sizeError = validateSyncImportFileSize(file.size);
  if (sizeError) return { ok: false, error: sizeError };

  const prepared = await prepareUploadAction({ fileSize: file.size });
  if (!prepared.ok) return { ok: false, error: prepared.error };

  const uploadResponse = await fetch(prepared.target.uploadUrl, {
    method: "PUT",
    headers: { "content-type": "application/json", "x-upsert": "false" },
    body: file,
  });
  if (!uploadResponse.ok) {
    return {
      ok: false,
      error: `ファイルのアップロードに失敗しました（${await describeUploadFailure(uploadResponse)}）`,
    };
  }

  return { ok: true, storageKey: prepared.target.storageKey };
}

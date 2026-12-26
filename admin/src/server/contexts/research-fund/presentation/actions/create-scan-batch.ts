"use server";
import "server-only";
import { revalidatePath } from "next/cache";
import { requireResearchFundWriter } from "@/server/contexts/auth/presentation/loaders/require-research-fund-writer";
import type { DocumentUpload } from "@/server/contexts/research-fund/domain/models/document-upload";
import { ScanBatchError } from "@/server/contexts/research-fund/domain/models/scan-batch";
import { requireJournalTarget } from "@/server/contexts/research-fund/presentation/loaders/load-journal-review";
import { notifyDocumentMasking } from "@/server/contexts/research-fund/presentation/loaders/load-document-masking";
import { buildCreateScanBatchUsecase } from "@/server/contexts/research-fund/presentation/loaders/load-scan";

export async function createScanBatch(
  politicianId: string,
  bookId: string,
  uploads: DocumentUpload[],
) {
  const user = await requireResearchFundWriter(politicianId);
  if (!(await requireJournalTarget(politicianId, bookId)))
    return { success: false as const, error: "現在の対象帳簿を選択し直してください" };
  if (!Array.isArray(uploads))
    return { success: false as const, error: "書類を1枚以上選んでください" };
  try {
    const documents = uploads.map((upload) => ({
      uploadKey: String(upload?.uploadKey),
      originalFilename: String(upload?.originalFilename),
    }));
    const result = await buildCreateScanBatchUsecase().execute({
      politicianId,
      bookId,
      userId: user.id,
      documents,
    });
    if (result.status === "invalid")
      return { success: false as const, error: result.errors[0].message };
    await notifyDocumentMasking();
    revalidatePath("/(auth)", "layout");
    return { success: true as const, batchId: result.value.batchId, count: documents.length };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof ScanBatchError
          ? error.message
          : "書類のアップロードに失敗しました。時間をおいて再度お試しください",
    };
  }
}

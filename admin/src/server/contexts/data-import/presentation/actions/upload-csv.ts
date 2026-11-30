import "server-only";

import { updateTag } from "next/cache";
import { prisma } from "@/server/contexts/shared/infrastructure/prisma";
import { PrismaTransactionRepository } from "@/server/contexts/shared/infrastructure/repositories/prisma-transaction.repository";
import { WebappCacheInvalidator } from "@/server/contexts/shared/infrastructure/services/webapp-cache-invalidator";
import { SavePreviewTransactionsUsecase } from "@/server/contexts/data-import/application/usecases/save-preview-transactions-usecase";
import type { PreviewTransaction } from "@/server/contexts/data-import/domain/models/preview-transaction";
import { requireRole } from "@/server/contexts/auth/presentation/loaders/require-role";

const transactionRepository = new PrismaTransactionRepository(prisma);
const cacheInvalidator = new WebappCacheInvalidator();
const uploadUsecase = new SavePreviewTransactionsUsecase(transactionRepository, cacheInvalidator);

export interface UploadCsvRequest {
  validTransactions: PreviewTransaction[];
  politicalOrganizationId: string;
}

export interface UploadCsvResponse {
  ok: boolean;
  processedCount: number;
  savedCount: number;
  skippedCount: number;
  /** タグが外されたため削除した取引の件数 */
  deletedCount: number;
  message: string;
  errors?: string[];
  /** 保存はできたが webapp のキャッシュを無効化できなかったときの理由 */
  cacheWarning?: string | null;
}

export async function uploadCsv(data: UploadCsvRequest): Promise<UploadCsvResponse> {
  "use server";
  await requireRole("political_fund");

  try {
    const { validTransactions, politicalOrganizationId } = data;

    if (!validTransactions || !Array.isArray(validTransactions)) {
      throw new Error("有効なトランザクションデータが指定されていません");
    }

    if (!politicalOrganizationId) {
      throw new Error("政治団体IDが指定されていません");
    }

    const result = await uploadUsecase.execute({
      validTransactions,
      politicalOrganizationId,
    });

    // 途中で失敗しても、保存・削除が確定した分があれば一覧のキャッシュを無効化する
    if (result.savedCount > 0 || result.deletedCount > 0) {
      updateTag("transactions-data");
      updateTag("transactions-for-csv");
    }

    if (result.errors.length > 0) {
      return {
        ok: false,
        processedCount: result.processedCount,
        savedCount: result.savedCount,
        skippedCount: result.skippedCount,
        deletedCount: result.deletedCount,
        message: `${result.processedCount}件を処理し、${result.savedCount}件を保存、${result.deletedCount}件を削除、${result.skippedCount}件をスキップしました`,
        errors: result.errors,
        cacheWarning: result.cacheWarning,
      };
    }

    const deletedMessage =
      result.deletedCount > 0 ? `、${result.deletedCount}件をタグが外されたため削除` : "";
    const message =
      result.skippedCount > 0
        ? `${result.processedCount}件を処理し、${result.savedCount}件を新規保存${deletedMessage}、${result.skippedCount}件を重複のためスキップしました`
        : `${result.processedCount}件を処理し、${result.savedCount}件を保存${deletedMessage}しました`;

    return {
      ok: true,
      processedCount: result.processedCount,
      savedCount: result.savedCount,
      skippedCount: result.skippedCount,
      deletedCount: result.deletedCount,
      message,
      cacheWarning: result.cacheWarning,
    };
  } catch (error) {
    console.error("Upload CSV error:", error);
    throw error instanceof Error ? error : new Error("サーバー内部エラーが発生しました");
  }
}

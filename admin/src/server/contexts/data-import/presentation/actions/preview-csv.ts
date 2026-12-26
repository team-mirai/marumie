"use server";

import { bufferToString } from "@/server/contexts/shared/domain/services/encoding-converter";
import { prisma } from "@/server/contexts/shared/infrastructure/prisma";
import { PrismaTransactionRepository } from "@/server/contexts/shared/infrastructure/repositories/prisma-transaction.repository";
import { PreviewMfCsvUsecase } from "@/server/contexts/data-import/application/usecases/preview-mf-csv-usecase";
import type { PreviewMfCsvResult } from "@/server/contexts/data-import/application/usecases/preview-mf-csv-usecase";
import { ImportFormatError } from "@/server/contexts/data-import/domain/errors/import-format-error";
import { MfCsvJournalSource } from "@/server/contexts/data-import/infrastructure/mf/mf-csv-journal-source";
import { requireRole } from "@/server/contexts/auth/presentation/loaders/require-role";
const transactionRepository = new PrismaTransactionRepository(prisma);
const previewUsecase = new PreviewMfCsvUsecase(transactionRepository, new MfCsvJournalSource());

export interface PreviewCsvRequest {
  file: File;
  politicalOrganizationId: string;
}

// why: Next.js は本番ビルドでサーバーアクションが投げた例外のメッセージを伏せるので、形式の誤りは例外ではなく ok: false で返す
export type PreviewCsvResponse =
  { ok: true; result: PreviewMfCsvResult } | { ok: false; error: string };

export async function previewCsv(data: PreviewCsvRequest): Promise<PreviewCsvResponse> {
  "use server";
  await requireRole("political_fund");

  try {
    const { file, politicalOrganizationId } = data;

    if (!file) {
      throw new Error("ファイルが選択されていません");
    }

    if (!politicalOrganizationId) {
      throw new Error("政治団体IDが指定されていません");
    }

    const csvBuffer = Buffer.from(await file.arrayBuffer());
    const csvContent = bufferToString(csvBuffer);

    const result = await previewUsecase.execute({
      csvContent,
      politicalOrganizationId,
    });

    return { ok: true, result };
  } catch (error) {
    if (error instanceof ImportFormatError) {
      return { ok: false, error: error.message };
    }
    console.error("Preview CSV error:", error);
    throw error instanceof Error ? error : new Error("サーバー内部エラーが発生しました");
  }
}

import { ImportedTransaction } from "@/server/contexts/data-import/domain/models/imported-transaction";
import "server-only";

import type { ITransactionRepository } from "@/server/contexts/shared/domain/repositories/transaction-repository.interface";
import type { ICacheInvalidator } from "@/server/contexts/shared/domain/services/cache-invalidator.interface";
import { JournalEntry } from "@/server/contexts/data-import/domain/models/journal-entry";
import { PreviewTransaction } from "@/server/contexts/data-import/domain/models/preview-transaction";
import { TransactionValidator } from "@/server/contexts/data-import/domain/services/transaction-validator";

export interface SavePreviewTransactionsInput {
  validTransactions: PreviewTransaction[];
  politicalOrganizationId: string;
}

interface SavePreviewTransactionsResult {
  processedCount: number;
  savedCount: number;
  skippedCount: number;
  deletedCount: number;
  errors: string[];
  cacheWarning: string | null;
}

export class SavePreviewTransactionsUsecase {
  constructor(
    private transactionRepository: ITransactionRepository,
    private cacheInvalidator: ICacheInvalidator,
    private validator: TransactionValidator = new TransactionValidator(),
  ) {}

  async execute(input: SavePreviewTransactionsInput): Promise<SavePreviewTransactionsResult> {
    const result: SavePreviewTransactionsResult = {
      processedCount: 0,
      savedCount: 0,
      skippedCount: 0,
      deletedCount: 0,
      errors: [],
      cacheWarning: null,
    };

    try {
      if (!input.validTransactions || input.validTransactions.length === 0) {
        result.errors.push("有効なトランザクションがありません");
        return result;
      }

      if (!input.politicalOrganizationId) {
        result.errors.push("政治組織IDが指定されていません");
        return result;
      }

      const politicalOrganizationId = input.politicalOrganizationId;
      const rebuiltTransactions = input.validTransactions.map((t) =>
        JournalEntry.fromReturnedPreview(t, politicalOrganizationId),
      );
      const existingTransactions = await this.transactionRepository.findByTransactionNos(
        rebuiltTransactions.map((t) => t.transaction_no),
        [politicalOrganizationId],
      );
      const judgedTransactions = this.validator.validatePreviewTransactions(
        rebuiltTransactions,
        existingTransactions,
      );
      const saveableTransactions = judgedTransactions.filter(PreviewTransaction.isSaveable);
      const deletableTransactions = judgedTransactions.filter(PreviewTransaction.isDeletable);

      result.processedCount = input.validTransactions.length;
      result.skippedCount = judgedTransactions.filter((t) => t.status === "skip").length;

      const insertTransactions = saveableTransactions.filter((t) => t.status === "insert");
      const updateTransactions = saveableTransactions.filter((t) => t.status === "update");

      if (insertTransactions.length > 0) {
        const createInputs = insertTransactions.map((transaction) =>
          ImportedTransaction.toCreateInput(transaction, politicalOrganizationId),
        );
        const createdTransactions = await this.transactionRepository.createMany(createInputs);
        result.savedCount += createdTransactions.length;
      }

      if (updateTransactions.length > 0) {
        const updateData = updateTransactions.map((transaction) => {
          const key = ImportedTransaction.existingTransactionKey(transaction);
          return {
            where: {
              politicalOrganizationId: BigInt(key.politicalOrganizationId),
              financialYear: key.financialYear,
              transactionNo: key.transactionNo,
            },
            update: ImportedTransaction.toUpdateInput(transaction),
          };
        });
        const updatedTransactions = await this.transactionRepository.updateMany(updateData);
        result.savedCount += updatedTransactions.length;
      }

      const deletingIds = new Set(
        deletableTransactions.flatMap((t) =>
          t.existingTransactionId ? [t.existingTransactionId] : [],
        ),
      );
      for (const id of deletingIds) {
        await this.transactionRepository.delete(id);
        result.deletedCount += 1;
      }
    } catch (error) {
      console.error("Upload CSV error:", error);
      result.errors.push("データの保存中にエラーが発生しました");
    }

    if (result.savedCount > 0 || result.deletedCount > 0) {
      try {
        await this.cacheInvalidator.invalidateWebappCache();
      } catch (error) {
        console.error("Webapp cache invalidation error:", error);
        result.cacheWarning =
          error instanceof Error ? error.message : "ウェブアプリのキャッシュを更新できませんでした";
      }
    }

    return result;
  }
}

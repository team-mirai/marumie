import "server-only";

import { ImportFormatError } from "@/server/contexts/data-import/domain/errors/import-format-error";
import type { IJournalSource } from "@/server/contexts/data-import/domain/repositories/journal-source.interface";
import { JournalEntry } from "@/server/contexts/data-import/domain/models/journal-entry";
import type { PreviewTransaction } from "@/server/contexts/data-import/domain/models/preview-transaction";
import { TransactionValidator } from "@/server/contexts/data-import/domain/services/transaction-validator";
import {
  createEmptyPreviewStatistics,
  calculatePreviewStatistics,
  calculatePreviewSummary,
  type PreviewStatistics,
  type PreviewSummary,
} from "@/server/contexts/data-import/domain/services/preview-stats-calculator";
import type { ITransactionRepository } from "@/server/contexts/shared/domain/repositories/transaction-repository.interface";

export interface PreviewMfCsvInput {
  csvContent: string;
  politicalOrganizationId: string;
}

export interface PreviewMfCsvResult {
  transactions: PreviewTransaction[];
  summary: PreviewSummary;
  statistics: PreviewStatistics;
}

export class PreviewMfCsvUsecase {
  constructor(
    private transactionRepository: ITransactionRepository,
    private journalSource: IJournalSource,
    private validator: TransactionValidator = new TransactionValidator(),
  ) {}

  async execute(input: PreviewMfCsvInput): Promise<PreviewMfCsvResult> {
    try {
      const entries = await this.journalSource.load(input.csvContent);

      if (entries.length === 0) {
        return {
          transactions: [],
          summary: calculatePreviewSummary([]),
          statistics: createEmptyPreviewStatistics(),
        };
      }

      // Get existing transactions first
      const transactionNos = entries.map((entry) => entry.transactionNo).filter(Boolean);

      const existingTransactions = await this.transactionRepository.findByTransactionNos(
        transactionNos,
        [input.politicalOrganizationId],
      );

      // Convert journal entries to preview transactions
      const convertedTransactions: PreviewTransaction[] = entries.map((entry) =>
        JournalEntry.toPreviewTransaction(entry, input.politicalOrganizationId),
      );

      // Validate converted transactions including duplicate check
      const previews = this.validator.validatePreviewTransactions(
        convertedTransactions,
        existingTransactions,
      );

      const summary = calculatePreviewSummary(previews);
      const statistics = calculatePreviewStatistics(previews);

      return {
        transactions: previews,
        summary,
        statistics,
      };
    } catch (error) {
      // 形式の誤りは利用者が直せるので、取引 0 件として扱わずに呼び出し元へ伝える
      if (error instanceof ImportFormatError) {
        throw error;
      }
      return {
        transactions: [],
        summary: calculatePreviewSummary([]),
        statistics: createEmptyPreviewStatistics(),
      };
    }
  }
}

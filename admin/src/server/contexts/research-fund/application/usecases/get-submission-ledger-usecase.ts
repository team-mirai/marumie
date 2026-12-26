import "server-only";
import { isBigIntId } from "@/server/contexts/research-fund/domain/models/entity-id";
import {
  RECEIPT_PRINT_SCOPES,
  type ReceiptPrintScope,
  selectReceiptPrintDocuments,
} from "@/server/contexts/research-fund/domain/models/receipt-print";
import { submissionLedgerWarnings } from "@/server/contexts/research-fund/domain/models/submission-ledger";
import type { SubmissionLedgerRepository } from "@/server/contexts/research-fund/domain/repositories/submission-ledger-repository.interface";

interface ReceiptPrintCount {
  readonly documentCount: number;
  readonly unnumberedCount: number;
}

export class GetSubmissionLedgerUsecase {
  constructor(private repository: SubmissionLedgerRepository) {}
  async execute(bookId: string) {
    if (!isBigIntId(bookId)) return null;
    const ledger = await this.repository.find(bookId);
    if (!ledger) return null;
    return {
      financialYear: ledger.financialYear,
      entryCount: ledger.entries.length,
      warnings: submissionLedgerWarnings(ledger.entries),
      receiptPrintCounts: Object.fromEntries(
        RECEIPT_PRINT_SCOPES.map((scope) => {
          const selection = selectReceiptPrintDocuments(ledger.entries, scope);
          return [
            scope,
            {
              documentCount: selection.documents.length,
              unnumberedCount: selection.unnumberedCount,
            },
          ];
        }),
      ) as Record<ReceiptPrintScope, ReceiptPrintCount>,
    };
  }
}

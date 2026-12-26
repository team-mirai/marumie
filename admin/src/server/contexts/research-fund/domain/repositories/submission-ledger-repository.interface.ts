import type {
  SubmissionLedgerBook,
  SubmissionLedgerEntry,
} from "@/server/contexts/research-fund/domain/models/submission-ledger";

export interface SubmissionLedger extends SubmissionLedgerBook {
  readonly entries: readonly SubmissionLedgerEntry[];
}

export interface SubmissionLedgerRepository {
  find(bookId: string): Promise<SubmissionLedger | null>;
  findDocumentStorageKeys(
    bookId: string,
    documentIds: readonly string[],
  ): Promise<ReadonlyMap<string, string>>;
}

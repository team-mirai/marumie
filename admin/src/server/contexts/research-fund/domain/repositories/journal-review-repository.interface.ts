import type {
  JournalWrite,
  ReviewAccount,
  ReviewEntry,
} from "@/server/contexts/research-fund/domain/models/journal-review";
import type { Payee, PayeeInput } from "@/server/contexts/research-fund/domain/models/payee";
import type { LegalCategoryOverrideInput } from "@/server/contexts/research-fund/domain/models/legal-category-override";
export interface JournalReviewRepository {
  list(bookId: string): Promise<ReviewEntry[]>;
  accounts(): Promise<ReviewAccount[]>;
  find(bookId: string, id: string): Promise<ReviewEntry | null>;
  findMany(bookId: string, ids: readonly string[]): Promise<ReviewEntry[]>;
  year(bookId: string): Promise<number | null>;
  termStart(bookId: string): Promise<string | null>;
  create(bookId: string, input: JournalWrite, userId: string): Promise<string>;
  update(bookId: string, entry: ReviewEntry, input: JournalWrite): Promise<{ updatedAt: string }>;
  discard(bookId: string, entry: ReviewEntry): Promise<void>;
  approveMany(bookId: string, entries: readonly ReviewEntry[]): Promise<void>;
  discardMany(bookId: string, entries: readonly ReviewEntry[]): Promise<void>;
  revertManyToDraft(bookId: string, entries: readonly ReviewEntry[]): Promise<void>;
  unpublish(bookId: string, entry: ReviewEntry): Promise<void>;
  revertToDraft(bookId: string, entry: ReviewEntry): Promise<void>;
  advancers(bookId: string): Promise<string[]>;
  setAdvancedBy(
    bookId: string,
    entries: readonly ReviewEntry[],
    advancedBy: string | null,
  ): Promise<void>;
  setReceiptAbsent(bookId: string, entry: ReviewEntry, receiptAbsent: boolean): Promise<void>;
  setReceiptAbsenceReason(bookId: string, entry: ReviewEntry, reason: string | null): Promise<void>;
  attachDocument(
    bookId: string,
    entry: ReviewEntry,
    document: { storageKey: string; mime: string; originalFilename: string },
  ): Promise<void>;
  replaceDocument(
    bookId: string,
    entry: ReviewEntry,
    document: { storageKey: string; mime: string; originalFilename: string },
  ): Promise<{ storageKey: string; maskedKey: string | null }>;
  politicianId(bookId: string): Promise<string | null>;
  setPayee(bookId: string, entries: readonly ReviewEntry[], payeeId: string | null): Promise<void>;
  createPayeeAndSetPayee(
    bookId: string,
    entries: readonly ReviewEntry[],
    politicianId: string,
    input: PayeeInput,
  ): Promise<Payee>;
  legalCategoryOverrideAllowed(bookId: string): Promise<boolean>;
  setLegalCategoryOverride(
    bookId: string,
    entry: ReviewEntry,
    input: LegalCategoryOverrideInput | null,
    userId: string,
  ): Promise<{ updatedAt: string }>;
  settleMany(bookId: string, entries: readonly ReviewEntry[], settledAt: string): Promise<void>;
  unsettleMany(bookId: string, entries: readonly ReviewEntry[]): Promise<void>;
}

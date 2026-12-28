import type {
  DocumentMasking,
  DocumentMaskingStatus,
  DocumentMaskingStatusCounts,
  StalledMaskingDestination,
} from "@/server/contexts/research-fund/domain/models/document-masking";
import type { DocumentMaskingRegion } from "@/server/contexts/research-fund/domain/models/masking-region";

export interface ClaimedMaskingDocument {
  documentId: string;
  storageKey: string;
  mime: string;
  instruction: string | null;
  startedAt: Date;
}

export interface StalledMaskingDocument {
  documentId: string;
  startedAt: Date | null;
  error: string | null;
}

export interface DocumentImages {
  storageKey: string;
  mime: string;
  maskedKey: string | null;
  status: DocumentMaskingStatus;
}

export interface DocumentMaskingRepository {
  findImages(bookId: string, documentId: string): Promise<DocumentImages | null>;
  confirm(input: {
    bookId: string;
    documentId: string;
    images: DocumentImages;
    userId: string;
    confirmedAt: Date;
  }): Promise<boolean>;
  unconfirm(bookId: string, documentId: string): Promise<boolean>;
  countConfirmed(statuses: readonly DocumentMaskingStatus[]): Promise<number>;
  findMaskedKey(bookId: string, documentId: string): Promise<string | null | undefined>;
  hasPublishedEntry(bookId: string, documentId: string): Promise<boolean>;
  listByBook(bookId: string): Promise<DocumentMasking[]>;
  countUnfinished(): Promise<{ pending: number; running: number }>;
  countByStatus(): Promise<DocumentMaskingStatusCounts>;
  requestAll(statuses: readonly DocumentMaskingStatus[]): Promise<number>;
  findStalled(staleBefore: Date): Promise<StalledMaskingDocument[]>;
  release(
    stalled: StalledMaskingDocument,
    destination: StalledMaskingDestination,
  ): Promise<boolean>;
  claimNext(): Promise<ClaimedMaskingDocument | null>;
  complete(input: {
    claimed: ClaimedMaskingDocument;
    maskedKey: string;
    regions: DocumentMaskingRegion[];
  }): Promise<{ recorded: true; replacedKey: string | null } | { recorded: false }>;
  fail(claimed: ClaimedMaskingDocument, error: string): Promise<void>;
  request(
    bookId: string,
    documentId: string,
    instruction: string | null,
    requestable: readonly DocumentMaskingStatus[],
  ): Promise<{ requested: true } | { requested: false; status: DocumentMaskingStatus } | null>;
}

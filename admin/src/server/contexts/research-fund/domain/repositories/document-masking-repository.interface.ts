import type {
  DocumentMasking,
  DocumentMaskingStatus,
  DocumentMaskingStatusCounts,
  StalledMaskingDestination,
} from "@/server/contexts/research-fund/domain/models/document-masking";
import type { DocumentMaskingRegion } from "@/server/contexts/research-fund/domain/models/masking-region";
import type { MaskingRevision } from "@/server/contexts/research-fund/domain/models/masking-revision";

export interface ClaimedMaskingDocument {
  documentId: string;
  storageKey: string;
  mime: string;
  instruction: string | null;
  startedAt: Date;
  revision: ClaimedMaskingRevision | null;
}

export interface ClaimedMaskingRevision {
  instruction: string;
  regions: DocumentMaskingRegion[] | null;
}

export interface StalledMaskingDocument {
  documentId: string;
  startedAt: Date | null;
  error: string | null;
  revisionInstruction: string | null;
}

export interface DocumentImages {
  storageKey: string;
  mime: string;
  maskedKey: string | null;
  status: DocumentMaskingStatus;
}

export interface RevisableDocument {
  images: DocumentImages;
  hasRegions: boolean;
}

export interface DocumentMaskingRepository {
  findImages(bookId: string, documentId: string): Promise<DocumentImages | null>;
  findRevisable(bookId: string, documentId: string): Promise<RevisableDocument | null>;
  requestRevision(input: {
    bookId: string;
    documentId: string;
    images: DocumentImages;
    revision: MaskingRevision;
  }): Promise<boolean>;
  settleRevision(claimed: ClaimedMaskingDocument, revision: MaskingRevision): Promise<void>;
  releaseRevision(stalled: StalledMaskingDocument, revision: MaskingRevision): Promise<boolean>;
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
    revision?: MaskingRevision;
  }): Promise<{ recorded: true; replacedKey: string | null } | { recorded: false }>;
  fail(claimed: ClaimedMaskingDocument, error: string): Promise<void>;
  request(
    bookId: string,
    documentId: string,
    instruction: string | null,
    requestable: readonly DocumentMaskingStatus[],
    viewed?: Pick<DocumentImages, "storageKey" | "maskedKey">,
  ): Promise<{ requested: true } | { requested: false; status: DocumentMaskingStatus } | null>;
}

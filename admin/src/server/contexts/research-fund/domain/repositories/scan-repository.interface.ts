import type {
  ScanBatchView,
  ScanJobStatus,
} from "@/server/contexts/research-fund/domain/models/scan-batch";
import type { ScanDraftEntry } from "@/server/contexts/research-fund/domain/services/scan-journal-builder";
import type { ResearchFundAccount } from "@/server/contexts/research-fund/domain/models/journal-posting";
import type { RereadCandidate } from "@/server/contexts/research-fund/domain/models/scan-reread";
import type { Payee, PayeeInput } from "@/server/contexts/research-fund/domain/models/payee";
import type { PayeeAliasName } from "@/server/contexts/research-fund/domain/models/payee-alias";

export interface CreateScanBatchInput {
  bookId: string;
  uploadedById: string;
  promptId: string;
  model: string;
  documents: { storageKey: string; mime: string; originalFilename: string }[];
}

export interface CreateRereadBatchInput {
  bookId: string;
  uploadedById: string;
  promptId: string;
  model: string;
  documentIds: string[];
  instruction: string;
}

export interface ClaimedScanJob {
  id: string;
  documentId: string;
  storageKey: string;
  mime: string;
  originalFilename: string;
  officePrompt: string;
  rereadInstruction: string | null;
}

export interface ScanRepository {
  createBatch(input: CreateScanBatchInput): Promise<string>;
  createRereadBatch(input: CreateRereadBatchInput): Promise<string>;
  findRereadCandidates(bookId: string, entryIds: string[]): Promise<RereadCandidate[]>;
  listBatches(bookId: string): Promise<ScanBatchView[]>;
  countUnfinished(bookId: string): Promise<{ queued: number; running: number }>;
  claimJobs(bookId: string, limit: number): Promise<ClaimedScanJob[]>;
  releaseStaleJobs(bookId: string, staleBefore: Date): Promise<number>;
  completeJob(input: {
    bookId: string;
    jobId: string;
    documentId: string;
    rawJson: unknown;
    entries: ScanDraftEntry[];
    userId: string;
    replaceDrafts: boolean;
    payeeId: string | null;
    newPayee: PayeeInput | null;
    payeeAlias: PayeeAliasName | null;
  }): Promise<void>;
  failJob(jobId: string, error: string, rawJson?: unknown): Promise<void>;
  findJobStatus(bookId: string, jobId: string): Promise<ScanJobStatus | null>;
  requeueJob(bookId: string, jobId: string, from: ScanJobStatus): Promise<boolean>;
  payees(bookId: string): Promise<(Payee & { aliases: string[] })[]>;
  accounts(): Promise<ResearchFundAccount[]>;
}

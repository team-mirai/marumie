import type {
  Payee,
  PayeeDeletionImpact,
  PayeeDeletionResult,
  PayeeInput,
  PayeeJournalEntry,
  PayeeSummary,
} from "@/server/contexts/research-fund/domain/models/payee";
import type { PayeeAlias } from "@/server/contexts/research-fund/domain/models/payee-alias";
import type {
  PayeeMergeCandidate,
  PayeeMergeResult,
} from "@/server/contexts/research-fund/domain/models/payee-merge";

export interface PayeeRepository {
  list(politicianId: string, bookId: string): Promise<PayeeSummary[]>;
  listJournalEntries(
    politicianId: string,
    id: string,
    bookId: string,
  ): Promise<PayeeJournalEntry[]>;
  find(politicianId: string, id: string): Promise<Payee | null>;
  create(politicianId: string, input: PayeeInput): Promise<Payee>;
  update(politicianId: string, id: string, input: PayeeInput): Promise<Payee>;
  listAliases(politicianId: string, id: string): Promise<PayeeAlias[]>;
  deleteAlias(politicianId: string, id: string, aliasId: string): Promise<boolean>;
  deletionImpact(politicianId: string, id: string): Promise<PayeeDeletionImpact | null>;
  delete(politicianId: string, id: string): Promise<PayeeDeletionResult>;
  listMergeCandidates(politicianId: string, id: string): Promise<PayeeMergeCandidate[]>;
  merge(politicianId: string, targetId: string, sourceId: string): Promise<PayeeMergeResult>;
}

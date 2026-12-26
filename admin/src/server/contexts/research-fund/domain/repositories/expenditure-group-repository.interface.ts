import type {
  ExpenditureGroupRecord,
  ExpenditureGroupWrite,
  LinkableEntry,
  LinkCandidate,
} from "@/server/contexts/research-fund/domain/models/expenditure-group";

export interface ExpenditureGroupRepository {
  book(bookId: string): Promise<{ policyComment: string } | null>;
  savePolicyComment(bookId: string, policyComment: string): Promise<void>;
  list(bookId: string): Promise<ExpenditureGroupRecord[]>;
  find(bookId: string, groupId: string): Promise<ExpenditureGroupRecord | null>;
  entries(bookId: string): Promise<LinkableEntry[]>;
  candidates(bookId: string): Promise<LinkCandidate[]>;
  create(bookId: string, input: ExpenditureGroupWrite): Promise<string>;
  update(bookId: string, groupId: string, input: ExpenditureGroupWrite): Promise<void>;
  remove(bookId: string, groupId: string): Promise<void>;
  reorder(bookId: string, groupIds: readonly string[]): Promise<void>;
}

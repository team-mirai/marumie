import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

export type JournalEntryStatus = "draft" | "approved" | "published";

type JournalEntrySource = "manual" | "scan" | "grant";

const INITIAL_STATUS: Record<JournalEntrySource, JournalEntryStatus> = {
  manual: "draft",
  scan: "draft",
  grant: "approved",
};

const allowed: readonly (readonly [JournalEntryStatus, JournalEntryStatus])[] = [
  ["draft", "approved"],
  ["approved", "draft"],
  ["approved", "published"],
  ["published", "approved"],
];

export interface JournalEntry {
  readonly status: JournalEntryStatus;
}

export const JournalEntry = {
  initialStatus(source: JournalEntrySource): JournalEntryStatus {
    return INITIAL_STATUS[source];
  },
  transition(
    entry: JournalEntry,
    nextStatus: JournalEntryStatus,
  ): ResearchFundResult<JournalEntry> {
    if (!allowed.some(([from, to]) => from === entry.status && to === nextStatus)) {
      return invalidResearchFundResult(
        "status",
        RF_ERROR_CODES.INVALID_STATUS_TRANSITION,
        "仕訳は下書きと確認済みの間、確認済みから公開済み、公開済みから確認済みへのみ変更できます",
      );
    }
    return { status: "valid", value: Object.freeze({ ...entry, status: nextStatus }) };
  },
};

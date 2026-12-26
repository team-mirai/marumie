import { settlementRejection } from "@/server/contexts/research-fund/domain/models/advance";
import type { DocumentMaskingStatus } from "@/server/contexts/research-fund/domain/models/document-masking";
import {
  JournalEntry,
  type JournalEntryStatus,
} from "@/server/contexts/research-fund/domain/models/journal-entry";
import {
  isAccountUnconfirmed,
  type JournalEdit,
  type ReviewEntry,
} from "@/server/contexts/research-fund/domain/models/journal-review";

export type OperableEntry = Pick<
  ReviewEntry,
  | "description"
  | "source"
  | "status"
  | "advancedBy"
  | "settledAt"
  | "entryDate"
  | "amount"
  | "accountKey"
  | "id"
  | "documentId"
  | "receiptAbsent"
  | "note"
  | "memo"
>;

export interface OperationRejection {
  one: string;
  many: string;
  bulkExclusion?: { reason: string; remedy: string };
}

export function allExcludedRejection(
  exclusions: readonly { reason: string; remedy: string }[],
  can: string,
): string {
  const reasons = [...new Set(exclusions.map((exclusion) => exclusion.reason))].join("か");
  const remedies = [...new Set(exclusions.map((exclusion) => exclusion.remedy))].join("。");
  return `選んだ仕訳はすべて${reasons}のため、${can}仕訳がありません。${remedies}`;
}

export function acceptsAll<T extends OperableEntry>(
  entries: readonly T[],
  judge: (entry: T) => OperationRejection | null,
): boolean {
  return (
    entries.length > 0 &&
    entries.every((entry) => {
      const rejection = judge(entry);
      return rejection === null || rejection.bulkExclusion !== undefined;
    })
  );
}

const UNSUPPORTED_ENTRY = "この画面で扱えない仕訳が選ばれています";

function published(entry: OperableEntry): OperationRejection | null {
  if (entry.status !== "published") return null;
  return {
    one: "公開中の仕訳は編集・破棄できません",
    many: `「${entry.description}」は公開中です`,
  };
}

function settled(entry: OperableEntry, one: string): OperationRejection | null {
  if (entry.settledAt === null) return null;
  return { one, many: `「${entry.description}」は精算済です（先に未精算に戻してください）` };
}

export const JournalOperation = {
  edit(
    entry: OperableEntry,
    amount: number,
    accountKey: string = entry.accountKey,
  ): OperationRejection | null {
    const rejection = published(entry);
    if (rejection) return rejection;
    if (entry.status === "approved" && isAccountUnconfirmed(accountKey))
      return {
        one: "科目を確定してから確認済にしてください",
        many: `「${entry.description}」は科目が要確認です`,
      };
    return entry.amount === amount
      ? null
      : settled(entry, "精算済の仕訳は金額を変更できません。先に未精算に戻してください");
  },
  editGrant(entry: OperableEntry, input: JournalEdit): OperationRejection | null {
    if (
      input.amount !== entry.amount ||
      input.description !== entry.description ||
      input.accountKey !== entry.accountKey ||
      input.note !== entry.note ||
      input.memo !== entry.memo
    )
      return { one: "支給は支給日だけを変更できます", many: UNSUPPORTED_ENTRY };
    return null;
  },
  approve(entry: OperableEntry, accountKey: string = entry.accountKey): OperationRejection | null {
    const rejection = published(entry);
    if (rejection) return rejection;
    if (entry.source === "grant") return { one: "支給はすでに確認済です", many: UNSUPPORTED_ENTRY };
    const result = JournalEntry.transition(entry, "approved");
    if (result.status === "invalid")
      return {
        one: result.errors[0].message,
        many: `「${entry.description}」は下書きではありません`,
      };
    if (isAccountUnconfirmed(accountKey))
      return {
        one: "科目を確定してから確認済にしてください",
        many: `「${entry.description}」は科目が要確認です`,
        bulkExclusion: { reason: "科目が要確認", remedy: "科目を確定してください" },
      };
    return null;
  },
  revertToDraft(entry: OperableEntry): OperationRejection | null {
    if (entry.source === "grant")
      return { one: "支給は下書きに戻せません", many: UNSUPPORTED_ENTRY };
    if (JournalEntry.transition(entry, "draft").status === "invalid")
      return {
        one: "確認済の仕訳だけを下書きに戻せます",
        many:
          entry.status === "published"
            ? `「${entry.description}」は公開中です`
            : `「${entry.description}」は確認済ではありません`,
      };
    return settled(entry, "精算済の仕訳は下書きに戻せません。先に未精算に戻してください");
  },
  discard(entry: OperableEntry): OperationRejection | null {
    const rejection = published(entry);
    if (rejection) return rejection;
    if (entry.source === "grant") return { one: "支給は破棄できません", many: UNSUPPORTED_ENTRY };
    return settled(entry, "精算済の仕訳は破棄できません。先に未精算に戻してください");
  },
  unpublish(entry: OperableEntry): OperationRejection | null {
    if (entry.status !== "published")
      return {
        one: "公開中の仕訳だけを確認済に戻せます",
        many: `「${entry.description}」は公開中ではありません`,
      };
    return null;
  },
  setAdvancedBy(entry: OperableEntry): OperationRejection | null {
    if (entry.source === "grant")
      return {
        one: "支給には立替者を設定できません",
        many: "立替者を設定できない仕訳（支給・返還など）が選ばれています",
      };
    return settled(entry, "精算済の仕訳は立替者を変更できません。先に未精算に戻してください");
  },
  setPayee(entry: OperableEntry): OperationRejection | null {
    if (entry.source === "grant")
      return {
        one: "支給には支払先を設定できません",
        many: "支払先を設定できない仕訳（支給・返還など）が選ばれています",
      };
    return null;
  },
  setReceiptAbsent(entry: OperableEntry): OperationRejection | null {
    if (entry.source === "grant")
      return {
        one: "支給は徴難にできません",
        many: "徴難にできない仕訳（支給・返還など）が選ばれています",
      };
    return null;
  },
  setReceiptAbsenceReason(entry: OperableEntry): OperationRejection | null {
    if (entry.source === "grant")
      return {
        one: "支給には徴し難かった事情を書けません",
        many: "徴し難かった事情を書けない仕訳（支給・返還など）が選ばれています",
      };
    if (!entry.receiptAbsent)
      return {
        one: "徴難の仕訳だけに徴し難かった事情を書けます。先に徴難にしてください",
        many: `「${entry.description}」は徴難ではありません`,
      };
    return null;
  },
  attachDocument(entry: OperableEntry): OperationRejection | null {
    if (entry.source === "grant")
      return { one: "支給には領収書を紐づけられません", many: UNSUPPORTED_ENTRY };
    if (entry.status === "published")
      return {
        one: "公開中の仕訳には領収書を紐づけられません。先に確認済に戻してください",
        many: `「${entry.description}」は公開中です`,
      };
    if (entry.documentId !== null)
      return {
        one: "すでに書類のある仕訳には領収書を紐づけられません",
        many: `「${entry.description}」には書類があります`,
      };
    return null;
  },
  replaceDocument(entry: OperableEntry): OperationRejection | null {
    if (entry.source === "grant")
      return { one: "支給には書類がありません", many: UNSUPPORTED_ENTRY };
    if (entry.status === "published")
      return {
        one: "公開中の仕訳の書類は差し替えられません。先に確認済に戻してください",
        many: `「${entry.description}」は公開中です`,
      };
    if (entry.documentId === null)
      return {
        one: "書類の無い仕訳です。差し替えではなく領収書を紐づけてください",
        many: `「${entry.description}」には書類がありません`,
      };
    return null;
  },
  settle(entry: OperableEntry): OperationRejection | null {
    if (entry.source === "grant")
      return {
        one: "支給は精算できません",
        many: "精算できない仕訳（支給・返還など）が選ばれています",
      };
    const reason = settlementRejection(entry);
    return reason ? { one: reason, many: reason } : null;
  },
  unsettle(entry: OperableEntry): OperationRejection | null {
    if (entry.source === "grant") return { one: "支給は精算していません", many: UNSUPPORTED_ENTRY };
    if (entry.settledAt === null)
      return {
        one: "精算済の仕訳だけを未精算に戻せます",
        many: `「${entry.description}」は未精算です`,
      };
    return null;
  },
};

export interface OperableState {
  statuses: readonly JournalEntryStatus[];
  expenseOnly: boolean;
  settled?: boolean;
  hasDocument?: boolean;
  advanced?: boolean;
  receiptAbsent?: boolean;
}

const UNPUBLISHED: readonly JournalEntryStatus[] = ["draft", "approved"];
const ANY_STATUS: readonly JournalEntryStatus[] = ["draft", "approved", "published"];

export const OPERABLE_STATES = {
  edit: { statuses: UNPUBLISHED, expenseOnly: false },
  approve: { statuses: ["draft"], expenseOnly: true },
  revertToDraft: { statuses: ["approved"], expenseOnly: true },
  discard: { statuses: UNPUBLISHED, expenseOnly: true, settled: false },
  unpublish: { statuses: ["published"], expenseOnly: false },
  setAdvancedBy: { statuses: ANY_STATUS, expenseOnly: true, settled: false },
  setPayee: { statuses: ANY_STATUS, expenseOnly: true },
  setReceiptAbsent: { statuses: ANY_STATUS, expenseOnly: true },
  setReceiptAbsenceReason: { statuses: ANY_STATUS, expenseOnly: true, receiptAbsent: true },
  attachDocument: { statuses: UNPUBLISHED, expenseOnly: true, hasDocument: false },
  replaceDocument: { statuses: UNPUBLISHED, expenseOnly: true, hasDocument: true },
  setLegalCategoryOverride: { statuses: UNPUBLISHED, expenseOnly: true },
  settle: {
    statuses: ["approved", "published"],
    expenseOnly: true,
    advanced: true,
    settled: false,
  },
  unsettle: { statuses: ANY_STATUS, expenseOnly: true, settled: true },
} as const satisfies Record<string, OperableState>;

const READING_JOB_STATUSES = ["queued", "running"] as const;
const MASKING_STATUS_AFTER_REPLACEMENT: DocumentMaskingStatus = "pending";

export const DocumentReplacement = {
  readingJobStatuses: READING_JOB_STATUSES,

  readingRejection(readingJobCount: number): string | null {
    if (readingJobCount === 0) return null;
    return "読み取り中の書類は差し替えられません。終わってからお試しください";
  },

  publishedEntriesRejection(publishedEntryCount: number): string | null {
    if (publishedEntryCount === 0) return null;
    return "この書類は公開中の仕訳にも紐づいているため差し替えられません。先に確認済に戻してください";
  },

  maskingStatusAfterReplacement: MASKING_STATUS_AFTER_REPLACEMENT,
};

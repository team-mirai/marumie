import { inheritedAdvancedBy } from "@/server/contexts/research-fund/domain/models/advance";
import { SCAN_BATCH_MAX_DOCUMENTS } from "@/server/contexts/research-fund/domain/models/scan-batch";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

export const REREAD_INSTRUCTION_MAX_LENGTH = 1000;

export const REREADABLE_STATUS = "draft";

export interface RereadCandidate {
  documentId: string;
  hasReviewedEntries: boolean;
}

interface RereadPlan {
  documentIds: string[];
  excludedCount: number;
}

interface RereadPreview {
  documentCount: number;
  draftCount: number;
  excludedDocumentCount: number;
  withoutDocumentCount: number;
  mixedAdvancerDocumentCount: number;
}

interface RereadEntry {
  id: string;
  status: "draft" | "approved" | "published";
  documentId: string | null;
  advancedBy: string | null;
}

export function isRereadable(entry: { status: RereadEntry["status"] }): boolean {
  return entry.status === REREADABLE_STATUS;
}

export function canRereadAll(entries: readonly { status: RereadEntry["status"] }[]): boolean {
  return entries.every(isRereadable);
}

export function validateRereadInstruction(value: string): ResearchFundResult<string> {
  const instruction = value.trim();
  if (instruction.length === 0) {
    return invalidResearchFundResult(
      "instruction",
      RF_ERROR_CODES.INVALID_REREAD_INSTRUCTION,
      "どう読み直すかの指示を入力してください",
    );
  }
  if (instruction.length > REREAD_INSTRUCTION_MAX_LENGTH) {
    return invalidResearchFundResult(
      "instruction",
      RF_ERROR_CODES.INVALID_REREAD_INSTRUCTION,
      `指示は${REREAD_INSTRUCTION_MAX_LENGTH}文字以内で入力してください`,
    );
  }
  return { status: "valid", value: instruction };
}

export function validateRereadSelection(
  entryIds: readonly string[],
): ResearchFundResult<undefined> {
  if (entryIds.length === 0) {
    return invalidResearchFundResult(
      "entryIds",
      RF_ERROR_CODES.INVALID_DOCUMENT,
      "読み直す下書きを選んでください",
    );
  }
  return { status: "valid", value: undefined };
}

export function planReread(candidates: readonly RereadCandidate[]): ResearchFundResult<RereadPlan> {
  const documentIds = [
    ...new Set(
      candidates
        .filter((candidate) => !candidate.hasReviewedEntries)
        .map((candidate) => candidate.documentId),
    ),
  ];
  const excludedCount = new Set(
    candidates
      .filter((candidate) => candidate.hasReviewedEntries)
      .map((candidate) => candidate.documentId),
  ).size;
  if (documentIds.length === 0) {
    return invalidResearchFundResult(
      "entryIds",
      RF_ERROR_CODES.INVALID_DOCUMENT,
      excludedCount > 0
        ? "選んだ下書きの書類には確認済・公開中の仕訳があるため、読み直せません"
        : "書類の紐づいた下書きを選んでください",
    );
  }
  if (documentIds.length > SCAN_BATCH_MAX_DOCUMENTS) {
    return invalidResearchFundResult(
      "entryIds",
      RF_ERROR_CODES.INVALID_DOCUMENT,
      `1回に読み直せる書類は${SCAN_BATCH_MAX_DOCUMENTS}件までです（${documentIds.length}件が対象です）`,
    );
  }
  return { status: "valid", value: { documentIds, excludedCount } };
}

export function previewReread(
  selected: readonly RereadEntry[],
  entries: readonly RereadEntry[],
): RereadPreview {
  const drafts = selected.filter(isRereadable);
  const documentIds = new Set(
    drafts.flatMap((entry) => (entry.documentId === null ? [] : [entry.documentId])),
  );
  const excluded = new Set(
    entries
      .filter(
        (entry) =>
          entry.documentId !== null && documentIds.has(entry.documentId) && !isRereadable(entry),
      )
      .map((entry) => entry.documentId),
  );
  const targets = [...documentIds].filter((documentId) => !excluded.has(documentId));
  const rebuilt = entries.filter(
    (entry) =>
      isRereadable(entry) && entry.documentId !== null && targets.includes(entry.documentId),
  );
  return {
    documentCount: targets.length,
    draftCount: rebuilt.length,
    excludedDocumentCount: excluded.size,
    withoutDocumentCount: drafts.filter((entry) => entry.documentId === null).length,
    mixedAdvancerDocumentCount: targets.filter(
      (documentId) =>
        inheritedAdvancedBy(
          rebuilt.filter((entry) => entry.documentId === documentId).map((e) => e.advancedBy),
        ).mixed,
    ).length,
  };
}

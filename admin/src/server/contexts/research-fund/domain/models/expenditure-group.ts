import { z } from "zod";
import { isSerialId } from "@/server/contexts/research-fund/domain/models/entity-id";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";
import type { LinkedEntrySummary } from "@/shared/research-fund/expenditure-group";

export class ExpenditureGroupError extends Error {}

const expenditureGroupEditSchema = z.object({
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().min(1),
  outcomes: z
    .array(
      z.object({
        label: z.string().trim().max(255),
        url: z.string().trim().max(2048),
      }),
    )
    .max(20),
  entryIds: z.array(z.string().refine(isSerialId)).max(500),
});
export type ExpenditureGroupEdit = z.infer<typeof expenditureGroupEditSchema>;

export function parseExpenditureGroupEdit(
  input: unknown,
): ResearchFundResult<ExpenditureGroupEdit> {
  const parsed = expenditureGroupEditSchema.safeParse(input);
  if (!parsed.success)
    return invalidResearchFundResult(
      "input",
      RF_ERROR_CODES.INVALID_GROUP_EDIT,
      "タイトルと説明を入力してください",
    );
  return { status: "valid", value: parsed.data };
}

export interface OutcomeWrite {
  label: string;
  url: string | null;
}
export interface ExpenditureGroupWrite {
  title: string;
  description: string;
  outcomes: readonly OutcomeWrite[];
  entryIds: readonly string[];
}

export interface LinkableEntry {
  id: string;
  entryDate: string;
  description: string;
  amount: number;
  groupId: string | null;
  published: boolean;
}

export interface LinkCandidate extends LinkableEntry {
  groupTitle: string | null;
  payeeName: string | null;
  accountLabel: string;
  note: string;
  memo: string;
  documentId: string | null;
}

export interface ExpenditureGroupRecord {
  id: string;
  title: string;
  description: string;
  outcomes: readonly OutcomeWrite[];
  entryIds: readonly string[];
}

export interface ExpenditureGroupSummary extends ExpenditureGroupRecord, LinkedEntrySummary {
  shownOnPublicPage: boolean;
}

const URL_PATTERN = /^https?:\/\/\S+$/;

export function normalizeOutcomes(
  outcomes: ExpenditureGroupEdit["outcomes"],
): readonly OutcomeWrite[] {
  return outcomes
    .filter((outcome) => outcome.label !== "" || outcome.url !== "")
    .map((outcome) => {
      if (outcome.url !== "" && !URL_PATTERN.test(outcome.url))
        throw new ExpenditureGroupError("成果物のURLは http:// または https:// で入力してください");
      if (outcome.label === "") throw new ExpenditureGroupError("成果物のラベルを入力してください");
      return { label: outcome.label, url: outcome.url === "" ? null : outcome.url };
    });
}

function normalizeEntryIds(entryIds: readonly string[]): readonly string[] {
  return [...new Set(entryIds)];
}

export function assertValidIds(...ids: readonly string[]): void {
  if (ids.some((id) => !isSerialId(id))) throw new ExpenditureGroupError("IDが不正です");
}

export function validateEntryLinks(
  groupId: string | null,
  entryIds: readonly string[],
  entries: readonly LinkableEntry[],
): ResearchFundResult<readonly string[]> {
  const unique = normalizeEntryIds(entryIds);
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  for (const entryId of unique) {
    const entry = byId.get(entryId);
    if (!entry)
      return invalidResearchFundResult(
        "entryIds",
        RF_ERROR_CODES.INVALID_ENTRY_LINK,
        "この帳簿にない仕訳は紐づけられません",
      );
    if (entry.groupId !== null && entry.groupId !== groupId)
      return invalidResearchFundResult(
        "entryIds",
        RF_ERROR_CODES.INVALID_ENTRY_LINK,
        "他の支出群に紐づいている仕訳は選べません",
      );
  }
  return { status: "valid", value: unique };
}

export function validateGroupOrder(
  groupIds: readonly string[],
): ResearchFundResult<readonly string[]> {
  if (new Set(groupIds).size !== groupIds.length)
    return invalidResearchFundResult(
      "groupIds",
      RF_ERROR_CODES.INVALID_GROUP_ORDER,
      "並び順の指定が重複しています",
    );
  return { status: "valid", value: groupIds };
}

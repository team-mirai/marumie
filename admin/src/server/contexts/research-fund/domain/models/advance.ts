import { isCalendarDate } from "@/server/contexts/research-fund/domain/models/calendar-date";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

export const ADVANCED_BY_MAX_LENGTH = 255;

export interface AdvanceEntry {
  readonly id: string;
  readonly description: string;
  readonly entryDate: string;
  readonly amount: number;
  readonly status: "draft" | "approved" | "published";
  readonly advancedBy: string | null;
  readonly settledAt: string | null;
}

interface AdvanceSummaryRow {
  advancedBy: string;
  count: number;
  total: number;
}

export function normalizeAdvancedBy(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export function validateAdvancedBy(value: string): ResearchFundResult<string | null> {
  const advancedBy = normalizeAdvancedBy(value);
  if (advancedBy !== null && advancedBy.length > ADVANCED_BY_MAX_LENGTH) {
    return invalidResearchFundResult(
      "advancedBy",
      RF_ERROR_CODES.INVALID_ADVANCED_BY,
      `立替者は${ADVANCED_BY_MAX_LENGTH}文字以内で入力してください`,
    );
  }
  return { status: "valid", value: advancedBy };
}

export function isUnsettledAdvance<T extends Pick<AdvanceEntry, "advancedBy" | "settledAt">>(
  entry: T,
): entry is T & { readonly advancedBy: string; readonly settledAt: null } {
  return entry.advancedBy !== null && entry.settledAt === null;
}

export function isSettledAdvance(entry: Pick<AdvanceEntry, "advancedBy" | "settledAt">): boolean {
  return entry.advancedBy !== null && entry.settledAt !== null;
}

export function settlementRejection(entry: AdvanceEntry): string | null {
  if (entry.advancedBy === null) return `「${entry.description}」は立替ではありません`;
  if (entry.settledAt !== null) return `「${entry.description}」はすでに精算済です`;
  if (entry.status === "draft")
    return `「${entry.description}」は下書きです（確認済・公開中の仕訳だけを精算できます）`;
  return null;
}

export function settlementHint(entry: AdvanceEntry): string | null {
  if (isUnsettledAdvance(entry) && entry.status === "draft")
    return "精算は確認済にしてからできます";
  return settlementRejection(entry);
}

export function earliestSettlementDate(entryDates: readonly string[]): string | null {
  return entryDates.reduce<string | null>(
    (max, date) => (max === null || date > max ? date : max),
    null,
  );
}

export function validateSettlementDate(
  value: string,
  entryDates: readonly string[],
  today: string,
): ResearchFundResult<string> {
  if (!isCalendarDate(value)) {
    return invalidResearchFundResult(
      "settledAt",
      RF_ERROR_CODES.INVALID_SETTLED_AT,
      "精算日を正しく入力してください",
    );
  }
  if (value > today) {
    return invalidResearchFundResult(
      "settledAt",
      RF_ERROR_CODES.INVALID_SETTLED_AT,
      "精算日に未来の日付は指定できません",
    );
  }
  const latest = earliestSettlementDate(entryDates);
  if (latest !== null && value < latest) {
    return invalidResearchFundResult(
      "settledAt",
      RF_ERROR_CODES.INVALID_SETTLED_AT,
      `精算日は仕訳の日付（${latest}）以降にしてください`,
    );
  }
  return { status: "valid", value };
}

export function summarizeUnsettledAdvances(entries: readonly AdvanceEntry[]): AdvanceSummaryRow[] {
  const rows = new Map<string, AdvanceSummaryRow>();
  for (const entry of entries) {
    if (!isUnsettledAdvance(entry)) continue;
    const row = rows.get(entry.advancedBy) ?? {
      advancedBy: entry.advancedBy,
      count: 0,
      total: 0,
    };
    row.count += 1;
    row.total += entry.amount;
    rows.set(entry.advancedBy, row);
  }
  return [...rows.values()].sort(
    (a, b) => b.total - a.total || a.advancedBy.localeCompare(b.advancedBy, "ja"),
  );
}

export function inheritedAdvancedBy(values: readonly (string | null)[]): {
  advancedBy: string | null;
  mixed: boolean;
} {
  const distinct = new Set(values);
  if (distinct.size === 1) {
    const only = [...distinct][0];
    if (only !== null) return { advancedBy: only, mixed: false };
  }
  const named = values.filter((value) => value !== null);
  return { advancedBy: null, mixed: named.length > 0 && distinct.size > 1 };
}

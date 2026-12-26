import type { ResearchFundRow } from "@/shared/research-fund/aggregation";
import type { ResearchFundLegalCategory } from "@/shared/research-fund/legal-category";

export const BANK_ACCOUNT_KEY = "bank";
export const CASH_ACCOUNT_KEY = "cash";
export const GRANT_INCOME_ACCOUNT_KEY = "grant-income";

export const EXPENSE_LINE = { side: "debit", account: { type: "expense" } } as const;
export const GRANT_LINE = { side: "credit", accountKey: GRANT_INCOME_ACCOUNT_KEY } as const;

type LineAmount = number | { toNumber(): number };

interface SidedLine {
  readonly side: string;
}
interface ExpenseCandidateLine extends SidedLine {
  readonly account: { readonly type: string };
}
interface GrantCandidateLine extends SidedLine {
  readonly accountKey: string;
}
export interface ReadableJournalLine extends ExpenseCandidateLine, GrantCandidateLine {}

const amountOf = (line: { readonly amount: LineAmount }): number =>
  typeof line.amount === "number" ? line.amount : line.amount.toNumber();

const sumOf = (lines: readonly { readonly amount: LineAmount }[]): number =>
  lines.reduce((total, line) => total + amountOf(line), 0);

export function isExpenseLine(line: ExpenseCandidateLine): boolean {
  return line.side === EXPENSE_LINE.side && line.account.type === EXPENSE_LINE.account.type;
}

export function isGrantLine(line: GrantCandidateLine): boolean {
  return line.side === GRANT_LINE.side && line.accountKey === GRANT_LINE.accountKey;
}

export function journalLineType(line: ReadableJournalLine): ResearchFundRow["type"] | null {
  if (isExpenseLine(line)) return "expense";
  if (isGrantLine(line)) return "grant";
  return null;
}

export function expenseLinesOf<T extends ExpenseCandidateLine>(lines: readonly T[]): T[] {
  return lines.filter(isExpenseLine);
}

export function expenseAmountOf(
  lines: readonly (ExpenseCandidateLine & { readonly amount: LineAmount })[],
): number {
  return sumOf(expenseLinesOf(lines));
}

export function grantAmountOf(
  lines: readonly (GrantCandidateLine & { readonly amount: LineAmount })[],
): number {
  return sumOf(lines.filter(isGrantLine));
}

export function entryAmountOf(lines: readonly (SidedLine & { readonly amount: LineAmount })[]): number {
  return sumOf(lines.filter((line) => line.side === "debit"));
}

export function researchFundRowsOf<T extends ReadableJournalLine & { readonly amount: LineAmount }>(
  entry: {
    readonly date: string;
    readonly lines: readonly T[];
    readonly legalCategoryOverride: ResearchFundLegalCategory | null;
  },
): { line: T; row: ResearchFundRow }[] {
  return entry.lines.flatMap((line) => {
    const type = journalLineType(line);
    if (!type) return [];
    const row: ResearchFundRow = {
      date: entry.date,
      accountKey: line.accountKey,
      amount: amountOf(line),
      type,
      ...(type === "expense" && entry.legalCategoryOverride
        ? { legalCategoryOverride: entry.legalCategoryOverride }
        : {}),
    };
    return [{ line, row }];
  });
}

export function twoLineAmountLineOf<T extends ReadableJournalLine & { readonly amount: LineAmount }>(
  lines: readonly T[],
  type: ResearchFundRow["type"],
): T | null {
  if (lines.length !== 2) return null;
  const amountLine = lines.find((line) =>
    type === "grant" ? isGrantLine(line) : isExpenseLine(line),
  );
  const bankSide = type === "grant" ? "debit" : "credit";
  const bankLine = lines.find(
    (line) => line.side === bankSide && line.accountKey === BANK_ACCOUNT_KEY,
  );
  if (!amountLine || !bankLine || amountOf(amountLine) !== amountOf(bankLine)) return null;
  return amountLine;
}

import { resolveExpenseAmount } from "@/server/contexts/report/domain/models/transaction-utils";

// why: 様式その14・その15 は、5 万円以上の支出を個別に記載し、未満を「その他の支出」に一括して記載する
export const EXPENSE_DETAIL_THRESHOLD = 50_000;

export const EXPENSE_DETAIL_THRESHOLD_LABEL = `${EXPENSE_DETAIL_THRESHOLD / 10_000}万円`;

export function resolveExpenseDetailAmount(debitAmount: number, creditAmount: number): number {
  return Math.round(resolveExpenseAmount(debitAmount, creditAmount));
}

export function isExpenseDetailRequired(debitAmount: number, creditAmount: number): boolean {
  return resolveExpenseDetailAmount(debitAmount, creditAmount) >= EXPENSE_DETAIL_THRESHOLD;
}

export type RawExpenseAmountCondition =
  | { debitAmount: { gte: number } }
  | { debitAmount: { lte: number }; creditAmount: { gte: number } };

export function getExpenseDetailRawAmountConditions(): RawExpenseAmountCondition[] {
  const minimumAmountRoundedUpToThreshold = EXPENSE_DETAIL_THRESHOLD - 0.5;
  return [
    { debitAmount: { gte: minimumAmountRoundedUpToThreshold } },
    { debitAmount: { lte: 0 }, creditAmount: { gte: minimumAmountRoundedUpToThreshold } },
  ];
}

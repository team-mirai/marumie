import { PL_CATEGORIES } from "@/shared/accounting/account-category";
import {
  type RawExpenseAmountCondition,
  getExpenseDetailRawAmountConditions,
  isExpenseDetailRequired,
} from "@/server/contexts/report/domain/models/expense-detail-threshold";

export const COUNTERPART_REQUIRED_INCOME_CATEGORIES = [
  // biome-ignore lint/complexity/useLiteralKeys: 日本語キー
  PL_CATEGORIES["借入金"].key,
  // biome-ignore lint/complexity/useLiteralKeys: 日本語キー
  PL_CATEGORIES["本部又は支部から供与された交付金に係る収入"].key,
] as const;

export const ROUTINE_EXPENSE_CATEGORIES = [
  // biome-ignore lint/complexity/useLiteralKeys: 日本語キー
  PL_CATEGORIES["光熱水費"].key,
  PL_CATEGORIES["備品・消耗品費"].key,
  // biome-ignore lint/complexity/useLiteralKeys: 日本語キー
  PL_CATEGORIES["事務所費"].key,
] as const;

export const POLITICAL_ACTIVITY_EXPENSE_CATEGORIES = [
  // biome-ignore lint/complexity/useLiteralKeys: 日本語キー
  PL_CATEGORIES["組織活動費"].key,
  // biome-ignore lint/complexity/useLiteralKeys: 日本語キー
  PL_CATEGORIES["選挙関係費"].key,
  // biome-ignore lint/complexity/useLiteralKeys: 日本語キー
  PL_CATEGORIES["機関紙誌の発行事業費"].key,
  // biome-ignore lint/complexity/useLiteralKeys: 日本語キー
  PL_CATEGORIES["宣伝事業費"].key,
  // biome-ignore lint/complexity/useLiteralKeys: 日本語キー
  PL_CATEGORIES["政治資金パーティー開催事業費"].key,
  // biome-ignore lint/complexity/useLiteralKeys: 日本語キー
  PL_CATEGORIES["その他の事業費"].key,
  // biome-ignore lint/complexity/useLiteralKeys: 日本語キー
  PL_CATEGORIES["調査研究費"].key,
  PL_CATEGORIES["寄附・交付金"].key,
  // biome-ignore lint/complexity/useLiteralKeys: 日本語キー
  PL_CATEGORIES["その他の経費"].key,
] as const;

export const COUNTERPART_REQUIRED_EXPENSE_CATEGORIES = [
  ...ROUTINE_EXPENSE_CATEGORIES,
  ...POLITICAL_ACTIVITY_EXPENSE_CATEGORIES,
] as const;

type CounterpartRequiredIncomeCategory = (typeof COUNTERPART_REQUIRED_INCOME_CATEGORIES)[number];

type CounterpartRequiredExpenseCategory = (typeof COUNTERPART_REQUIRED_EXPENSE_CATEGORIES)[number];

export function isCounterpartRequired(
  transactionType: "income" | "expense",
  categoryKey: string,
): boolean {
  if (transactionType === "income") {
    return COUNTERPART_REQUIRED_INCOME_CATEGORIES.includes(
      categoryKey as CounterpartRequiredIncomeCategory,
    );
  }
  if (transactionType === "expense") {
    return COUNTERPART_REQUIRED_EXPENSE_CATEGORIES.includes(
      categoryKey as CounterpartRequiredExpenseCategory,
    );
  }
  return false;
}

export function requiresCounterpartDetail(
  transactionType: "income" | "expense",
  categoryKey: string,
  debitAmount: number,
  creditAmount: number,
  isGrantExpenditure: boolean,
): boolean {
  if (!isCounterpartRequired(transactionType, categoryKey)) {
    return false;
  }
  if (transactionType === "expense") {
    return isGrantExpenditure || isExpenseDetailRequired(debitAmount, creditAmount);
  }
  return true;
}

interface CounterpartDetailCriterion {
  transactionType: "income" | "expense";
  categoryKeys: readonly string[];
  amountConditions: RawExpenseAmountCondition[] | null;
  grantExpenditureOnly: boolean;
}

export function getCounterpartDetailCriteria(): CounterpartDetailCriterion[] {
  return [
    {
      transactionType: "expense",
      categoryKeys: COUNTERPART_REQUIRED_EXPENSE_CATEGORIES,
      amountConditions: getExpenseDetailRawAmountConditions(),
      grantExpenditureOnly: false,
    },
    {
      transactionType: "expense",
      categoryKeys: COUNTERPART_REQUIRED_EXPENSE_CATEGORIES,
      amountConditions: null,
      grantExpenditureOnly: true,
    },
    {
      transactionType: "income",
      categoryKeys: COUNTERPART_REQUIRED_INCOME_CATEGORIES,
      amountConditions: null,
      grantExpenditureOnly: false,
    },
  ];
}

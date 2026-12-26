import { PL_CATEGORIES } from "@/shared/accounting/account-category";
import type { TransactionType } from "@/shared/models/transaction";

export interface CategoryPillSource {
  debit_account: string;
  credit_account: string;
  transaction_type: TransactionType | null | undefined;
}

interface CategoryPillStyle {
  label: string;
  fontColor: string;
  borderColor: string;
  bgColor: string;
}

const INCOME_FONT_COLOR = "#47474C";
const FALLBACK_CATEGORY_COLOR = "#99F6E4";

const NON_CASH_JOURNAL_PILL: CategoryPillStyle = {
  label: "-",
  fontColor: "#666666",
  borderColor: "#CCCCCC",
  bgColor: "#FFFFFF",
};

function resolveCategoryAccount(source: CategoryPillSource): string {
  const debitInfo = PL_CATEGORIES[source.debit_account];
  return debitInfo?.type === "expense" ? source.debit_account : source.credit_account;
}

function isIncomeTransactionType(type: TransactionType | null | undefined): boolean {
  return type === "income";
}

export function resolveCategoryPill(source: CategoryPillSource): CategoryPillStyle {
  if (source.transaction_type === "non_cash_journal") {
    return NON_CASH_JOURNAL_PILL;
  }

  const account = resolveCategoryAccount(source);
  const mapping = PL_CATEGORIES[account];
  const isIncome = mapping
    ? mapping.type === "income"
    : isIncomeTransactionType(source.transaction_type);
  const label = mapping?.shortLabel ?? account;

  if (mapping?.color) {
    const color = mapping.color;
    return isIncome
      ? { label, fontColor: INCOME_FONT_COLOR, borderColor: color, bgColor: color }
      : { label, fontColor: color, borderColor: color, bgColor: "#FFFFFF" };
  }

  return {
    label,
    fontColor: INCOME_FONT_COLOR,
    borderColor: FALLBACK_CATEGORY_COLOR,
    bgColor: isIncome ? FALLBACK_CATEGORY_COLOR : "#FFFFFF",
  };
}

export function resolveCategoryPillByKey(categoryKey: string): CategoryPillStyle {
  const mapping = Object.values(PL_CATEGORIES).find((value) => value.key === categoryKey);
  if (!mapping) {
    return {
      label: categoryKey,
      fontColor: INCOME_FONT_COLOR,
      borderColor: FALLBACK_CATEGORY_COLOR,
      bgColor: "#FFFFFF",
    };
  }
  const { color, shortLabel } = mapping;
  return mapping.type === "income"
    ? { label: shortLabel, fontColor: INCOME_FONT_COLOR, borderColor: color, bgColor: color }
    : { label: shortLabel, fontColor: color, borderColor: color, bgColor: "#FFFFFF" };
}

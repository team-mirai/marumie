import { BS_CATEGORIES, LOAN_ACCOUNT, PL_CATEGORIES } from "@/shared/accounting/account-category";
import type {
  SankeyCategoryAggregationResult,
  TransactionCategoryAggregation,
} from "@/server/contexts/public-finance/domain/repositories/transaction-repository.interface";

interface AccountSideTotal {
  account: string;
  tag?: string;
  amount: number;
}

interface BuildOptions {
  useTagAsSubcategory?: boolean;
}

type AccountKind = "income" | "expense" | "balance-sheet" | "unknown";

// why: 政治資金収支報告書の様式では、借入金の返済を「（6）その他の経費」に計上する
const LOAN_REPAYMENT_EXPENSE_ACCOUNT = "その他の経費";

export function buildNetCategoryAggregation(
  creditSide: AccountSideTotal[],
  debitSide: AccountSideTotal[],
  options: BuildOptions = {},
): SankeyCategoryAggregationResult {
  const income = new Map<string, TransactionCategoryAggregation>();
  const expense = new Map<string, TransactionCategoryAggregation>();

  for (const item of creditSide) {
    const kind = classifyAccount(item.account);
    if (kind === "balance-sheet") {
      continue;
    }
    if (kind === "expense") {
      accumulate(expense, item, -item.amount, options);
    } else {
      accumulate(income, item, item.amount, options);
    }
  }

  for (const item of debitSide) {
    const kind = classifyAccount(item.account);
    if (kind === "balance-sheet") {
      continue;
    }
    if (item.account === LOAN_ACCOUNT) {
      accumulate(
        expense,
        { ...item, account: LOAN_REPAYMENT_EXPENSE_ACCOUNT },
        item.amount,
        options,
      );
      continue;
    }
    if (kind === "income") {
      accumulate(income, item, -item.amount, options);
    } else {
      accumulate(expense, item, item.amount, options);
    }
  }

  return {
    income: Array.from(income.values()),
    expense: Array.from(expense.values()),
  };
}

function classifyAccount(account: string): AccountKind {
  if (Object.hasOwn(PL_CATEGORIES, account)) {
    return PL_CATEGORIES[account].type;
  }
  if (Object.hasOwn(BS_CATEGORIES, account)) {
    return "balance-sheet";
  }
  return "unknown";
}

function accumulate(
  target: Map<string, TransactionCategoryAggregation>,
  item: AccountSideTotal,
  amount: number,
  options: BuildOptions,
): void {
  const mapping: { category: string; subcategory?: string } = Object.hasOwn(
    PL_CATEGORIES,
    item.account,
  )
    ? PL_CATEGORIES[item.account]
    : { category: item.account };

  const subcategory = options.useTagAsSubcategory ? item.tag || undefined : mapping.subcategory;
  const key = subcategory ? `${mapping.category}|${subcategory}` : mapping.category;

  const existing = target.get(key);
  if (existing) {
    existing.totalAmount += amount;
    return;
  }

  target.set(key, {
    category: mapping.category,
    subcategory,
    totalAmount: amount,
  });
}

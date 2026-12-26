import type { Transaction } from "@/shared/models/transaction";
import {
  LOAN_ACCOUNT,
  PL_CATEGORIES,
  type CategoryMapping,
} from "@/shared/accounting/account-category";
import { jstDateParts } from "@/shared/date/jst";

export type DisplayTransactionType = "income" | "expense";

export interface DisplayTransaction {
  id: string;
  date: Date;
  yearmonth: string;
  transactionType: DisplayTransactionType;
  isReversal: boolean;
  category: string;
  subcategory?: string;
  account: string;
  categoryKey: string;
  label: string;
  shortLabel: string;
  friendly_category: string;
  absAmount: number;
  amount: number;
}

export function formatYearMonth(date: Date): string {
  const { year, month } = jstDateParts(date);
  return `${year}.${String(month).padStart(2, "0")}`;
}

export function getCategoryMapping(account: string): CategoryMapping {
  return (
    PL_CATEGORIES[account] || {
      category: "unknown",
      subcategory: "unknown",
      color: "#99F6E4",
      shortLabel: "不明",
    }
  );
}

interface CashFlowReading {
  transactionType: DisplayTransactionType;
  account: string;
  isReversal: boolean;
  netAmount: number;
}

export function readTransactionAsCashFlow(transaction: Transaction): CashFlowReading {
  const debitType = plTypeOf(transaction.debit_account);
  const creditType = plTypeOf(transaction.credit_account);

  if (debitType === "expense" || transaction.debit_account === LOAN_ACCOUNT) {
    return occurrence("expense", transaction.debit_account, transaction.debit_amount);
  }
  if (debitType === "income") {
    return reversal("income", transaction.debit_account, transaction.debit_amount);
  }
  if (creditType === "income") {
    return occurrence("income", transaction.credit_account, transaction.credit_amount);
  }
  if (creditType === "expense") {
    return reversal("expense", transaction.credit_account, transaction.credit_amount);
  }

  return transaction.transaction_type === "expense"
    ? occurrence("expense", transaction.debit_account, transaction.debit_amount)
    : occurrence("income", transaction.credit_account, transaction.credit_amount);
}

function plTypeOf(account: string): DisplayTransactionType | undefined {
  return Object.hasOwn(PL_CATEGORIES, account) ? PL_CATEGORIES[account].type : undefined;
}

function occurrence(
  transactionType: DisplayTransactionType,
  account: string,
  amount: number,
): CashFlowReading {
  return { transactionType, account, isReversal: false, netAmount: Math.abs(amount) };
}

function reversal(
  transactionType: DisplayTransactionType,
  account: string,
  amount: number,
): CashFlowReading {
  return { transactionType, account, isReversal: true, netAmount: -Math.abs(amount) };
}

export function calculateDisplayAmount(transaction: Transaction): {
  absAmount: number;
  amount: number;
} {
  const { transactionType, netAmount } = readTransactionAsCashFlow(transaction);

  const absAmount = Math.abs(netAmount);
  // why: JS では 0 の符号を反転すると -0 になるので、反転は 0 以外に限る
  const amount = transactionType === "expense" && netAmount !== 0 ? -netAmount : netAmount;

  return { absAmount, amount };
}

export function convertToDisplayTransaction(transaction: Transaction): DisplayTransaction {
  const yearmonth = formatYearMonth(new Date(transaction.transaction_date));
  const { transactionType, account, isReversal } = readTransactionAsCashFlow(transaction);
  const categoryMapping = getCategoryMapping(account);
  const { absAmount, amount } = calculateDisplayAmount(transaction);

  return {
    id: transaction.id,
    date: transaction.transaction_date,
    yearmonth,
    transactionType,
    isReversal,
    category: categoryMapping.category,
    subcategory: categoryMapping.subcategory,
    account,
    categoryKey: transaction.category_key,
    label: transaction.label || "",
    shortLabel: categoryMapping.shortLabel,
    friendly_category: transaction.friendly_category,
    absAmount,
    amount,
  };
}

export function convertToDisplayTransactions(transactions: Transaction[]): DisplayTransaction[] {
  return transactions.map(convertToDisplayTransaction);
}

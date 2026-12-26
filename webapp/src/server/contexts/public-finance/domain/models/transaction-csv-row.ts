import type { Transaction } from "@/shared/models/transaction";
import { readTransactionAsCashFlow } from "@/server/contexts/public-finance/domain/models/display-transaction";

export const TRANSACTION_CSV_HEADERS = [
  "日付",
  "政治団体名",
  "タイプ",
  "金額",
  "カテゴリ",
  "詳細区分",
  "ラベル",
] as const;

interface TransactionCsvRow {
  date: string;
  politicalOrganizationName: string;
  typeLabel: "収入" | "支出";
  amount: number;
  account: string;
  friendlyCategory: string;
  label: string;
}

export function toTransactionCsvRow(
  transaction: Transaction & { political_organization_name: string },
): TransactionCsvRow {
  const cashFlow = readTransactionAsCashFlow(transaction);
  return {
    date: new Date(transaction.transaction_date).toISOString().split("T")[0],
    politicalOrganizationName: transaction.political_organization_name,
    typeLabel: cashFlow.transactionType === "income" ? "収入" : "支出",
    amount: cashFlow.netAmount,
    account: cashFlow.account,
    friendlyCategory: transaction.friendly_category,
    label: transaction.label,
  };
}

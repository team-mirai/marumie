import type { Transaction } from "@/shared/models/transaction";
import { readTransactionAsCashFlow } from "@/server/contexts/public-finance/domain/models/display-transaction";

/**
 * TransactionCsvRow ドメインモデル
 *
 * CSV ダウンロードの 1 行に載せる値を表現する。
 * 種別・金額・科目は画面の一覧と同じ読み方（readTransactionAsCashFlow）で決める。
 * 返金・取り消しは金額がマイナスになる。
 */

/** CSV の列見出し（TransactionCsvRow の並び順） */
export const TRANSACTION_CSV_HEADERS = [
  "日付",
  "政治団体名",
  "タイプ",
  "金額",
  "カテゴリ",
  "詳細区分",
  "ラベル",
] as const;

/**
 * CSV の 1 行分の値（エスケープ前）
 */
interface TransactionCsvRow {
  /** "YYYY-MM-DD" 形式（UTC） */
  date: string;
  politicalOrganizationName: string;
  typeLabel: "収入" | "支出";
  amount: number;
  account: string;
  friendlyCategory: string;
  label: string;
}

/**
 * 取引を CSV の 1 行分の値に変換する
 * @param transaction 政治団体名付きの取引
 * @returns CSV の 1 行分の値
 */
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

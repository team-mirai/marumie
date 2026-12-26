import { createHash } from "crypto";
import type { Transaction, TransactionType } from "@/shared/models/transaction";
import type {
  CreateTransactionInput,
  UpdateTransactionInput,
} from "@/server/contexts/shared/domain/transaction";

/**
 * 取り込み元（会計ソフトの CSV など）から取り込んだ取引。取り込み元に依存しない。
 * 新規・更新などの取り込みの判定は PreviewTransaction が担い、この型は取引そのものの内容だけを持つ
 */
export interface ImportedTransaction {
  political_organization_id: string;
  transaction_no: string;
  transaction_date: Date;
  /** 収支として扱えない科目の組み合わせなら null（保存できない） */
  transaction_type: TransactionType | null;
  debit_account: string;
  debit_sub_account: string | undefined;
  debit_amount: number;
  credit_account: string;
  credit_sub_account: string | undefined;
  credit_amount: number;
  description: string | undefined;
  label: string | undefined;
  friendly_category: string;
  category_key: string;
  /** 内容のハッシュ。既存の取引と内容が変わったかの判定に使う */
  hash: string;
}

/** 既存の取引を特定するキー。取り込み元の取引No は年度ごとに振り直されるため、団体・年度・取引No の組で特定する */
interface ExistingTransactionKey {
  politicalOrganizationId: string;
  financialYear: number;
  transactionNo: string;
}

/**
 * 取り込んだ取引の業務ルール（年度・既存の取引の見分け方・ハッシュ・保存用の値への変換）
 */
export const ImportedTransaction = {
  /**
   * 取引の内容からハッシュ値を生成する。既存の取引と内容が同じかの比較に使う。
   * 対象の項目や形式を変えると、次回の取り込みで既存の取引がすべて「更新」と判定されるので変えないこと
   */
  generateHash: (transaction: Omit<ImportedTransaction, "hash">): string => {
    const hashData = {
      transaction_no: transaction.transaction_no,
      transaction_date: normalizeDate(transaction.transaction_date),
      transaction_type: transaction.transaction_type || "",
      debit_account: transaction.debit_account,
      debit_sub_account: transaction.debit_sub_account || "",
      debit_amount: transaction.debit_amount,
      credit_account: transaction.credit_account,
      credit_sub_account: transaction.credit_sub_account || "",
      credit_amount: transaction.credit_amount,
      description: transaction.description || "",
      label: transaction.label || "",
      friendly_category: transaction.friendly_category || "",
      category_key: transaction.category_key || "",
    };

    const jsonString = JSON.stringify(hashData, Object.keys(hashData).sort());

    return createHash("sha256").update(jsonString, "utf8").digest("hex");
  },

  /**
   * 取引日から会計年度を算出する
   * 1月始まりの年度として計算
   */
  extractFinancialYear: (date: Date): number => {
    const startOfFinancialYear = 1;
    const year = date.getFullYear();
    const month = date.getMonth() + 1;

    return month >= startOfFinancialYear ? year : year - 1;
  },

  /**
   * この取引に対応する既存の取引を特定するキー
   */
  existingTransactionKey: (tx: ImportedTransaction): ExistingTransactionKey => ({
    politicalOrganizationId: tx.political_organization_id,
    financialYear: ImportedTransaction.extractFinancialYear(tx.transaction_date),
    transactionNo: tx.transaction_no,
  }),

  /**
   * 既存の取引のうち、この取引と同じ取引（団体・年度・取引No が一致するもの）を探す
   */
  findExisting: (
    tx: ImportedTransaction,
    existingTransactions: Transaction[],
  ): Transaction | undefined => {
    const key = ImportedTransaction.existingTransactionKey(tx);
    return existingTransactions.find(
      (existing) =>
        existing.political_organization_id === key.politicalOrganizationId &&
        existing.financial_year === key.financialYear &&
        existing.transaction_no === key.transactionNo,
    );
  },

  /**
   * 新規に保存する値に変換する
   */
  toCreateInput: (
    tx: ImportedTransaction,
    politicalOrganizationId: string,
  ): CreateTransactionInput => ({
    political_organization_id: politicalOrganizationId,
    ...toSavedValues(tx),
  }),

  /**
   * 既存の取引を更新する値に変換する
   */
  toUpdateInput: (tx: ImportedTransaction): UpdateTransactionInput => toSavedValues(tx),
} as const;

/**
 * 保存する値（団体を除く）。取り込み元に無い項目（部門・取引先・税区分・メモ）は空にする
 */
function toSavedValues(
  tx: ImportedTransaction,
): Omit<CreateTransactionInput, "political_organization_id"> {
  if (tx.transaction_type === null) {
    throw new Error(`Invalid transaction type: ${tx.transaction_type}`);
  }

  return {
    transaction_no: tx.transaction_no,
    transaction_date: tx.transaction_date,
    financial_year: ImportedTransaction.extractFinancialYear(tx.transaction_date),
    transaction_type: tx.transaction_type,
    debit_account: tx.debit_account,
    debit_sub_account: tx.debit_sub_account || "",
    debit_department: "",
    debit_partner: "",
    debit_tax_category: "",
    debit_amount: tx.debit_amount,
    credit_account: tx.credit_account,
    credit_sub_account: tx.credit_sub_account || "",
    credit_department: "",
    credit_partner: "",
    credit_tax_category: "",
    credit_amount: tx.credit_amount,
    description: tx.description || "",
    label: tx.label || "",
    friendly_category: tx.friendly_category || "",
    memo: "",
    category_key: tx.category_key,
    hash: tx.hash,
  };
}

/**
 * 日付を正規化してハッシュの一貫性を保つ
 */
function normalizeDate(date: Date | string): string {
  if (typeof date === "string") {
    const parsedDate = new Date(date);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new Error(`Invalid date string: ${date}`);
    }
    return parsedDate.toISOString().split("T")[0];
  }

  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid Date object: ${date}`);
  }

  return date.toISOString().split("T")[0];
}

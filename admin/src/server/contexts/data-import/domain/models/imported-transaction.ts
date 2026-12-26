import { createHash } from "crypto";
import type { Transaction, TransactionType } from "@/shared/models/transaction";
import type {
  CreateTransactionInput,
  UpdateTransactionInput,
} from "@/server/contexts/shared/domain/transaction";
import { jstDateParts } from "@/shared/date/jst";

export interface ImportedTransaction {
  political_organization_id: string;
  transaction_no: string;
  transaction_date: Date;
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
  hash: string;
}

// why: 取り込み元の会計ソフトは取引No を年度ごとに振り直すので、団体・年度・取引No の組で既存の取引を特定する
interface ExistingTransactionKey {
  politicalOrganizationId: string;
  financialYear: number;
  transactionNo: string;
}

export const ImportedTransaction = {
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

  extractFinancialYear: (date: Date): number => {
    const startOfFinancialYear = 1;
    const { year, month } = jstDateParts(date);

    return month >= startOfFinancialYear ? year : year - 1;
  },

  existingTransactionKey: (tx: ImportedTransaction): ExistingTransactionKey => ({
    politicalOrganizationId: tx.political_organization_id,
    financialYear: ImportedTransaction.extractFinancialYear(tx.transaction_date),
    transactionNo: tx.transaction_no,
  }),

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

  toCreateInput: (
    tx: ImportedTransaction,
    politicalOrganizationId: string,
  ): CreateTransactionInput => ({
    political_organization_id: politicalOrganizationId,
    ...toSavedValues(tx),
  }),

  toUpdateInput: (tx: ImportedTransaction): UpdateTransactionInput => toSavedValues(tx),
} as const;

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

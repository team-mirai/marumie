export type TransactionType =
  | "income"
  | "expense"
  | "non_cash_journal";

export interface Transaction {
  id: string;
  political_organization_id: string;
  transaction_no: string;
  transaction_date: Date;
  financial_year: number;
  transaction_type: TransactionType;
  debit_account: string;
  debit_sub_account?: string;
  debit_department?: string;
  debit_partner?: string;
  debit_tax_category?: string;
  debit_amount: number;
  credit_account: string;
  credit_sub_account?: string;
  credit_department?: string;
  credit_partner?: string;
  credit_tax_category?: string;
  credit_amount: number;
  description?: string;
  friendly_category: string;
  memo?: string;
  category_key: string;
  label: string;
  hash: string;
  created_at: Date;
  updated_at: Date;
}


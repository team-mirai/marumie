import { ImportedTransaction } from "@/server/contexts/data-import/domain/models/imported-transaction";
import { BS_CATEGORIES, CASH_ACCOUNTS, PL_CATEGORIES } from "@/shared/accounting/account-category";
import type { TransactionType } from "@/shared/models/transaction";
import type { PreviewTransaction } from "@/server/contexts/data-import/domain/models/preview-transaction";

export interface JournalEntrySide {
  account: string;
  subAccount: string | undefined;
  amount: number | null;
  rawAmount: string;
}

export interface JournalEntry {
  transactionNo: string;
  transactionDate: Date | null;
  rawTransactionDate: string;
  debit: JournalEntrySide;
  credit: JournalEntrySide;
  description: string | undefined;
  label: string | undefined;
  friendlyCategory: string;
}

interface JournalEntryClassification {
  transactionType: TransactionType | null;
  categoryKey: string;
}

const UNPARSED_DATE_PLACEHOLDER = "1970-01-01";
const UNPARSED_AMOUNT_PLACEHOLDER = 0;

const isPL = (account: string): boolean => Object.hasOwn(PL_CATEGORIES, account);
const isBS = (account: string): boolean => Object.hasOwn(BS_CATEGORIES, account);
const isCashEquivalent = (account: string): boolean => CASH_ACCOUNTS.has(account);

function determineCategoryKey(debitAccount: string, creditAccount: string): string {
  if (isPL(debitAccount)) {
    return PL_CATEGORIES[debitAccount]?.key ?? "undefined";
  }
  if (isPL(creditAccount)) {
    return PL_CATEGORIES[creditAccount]?.key ?? "undefined";
  }
  return "undefined";
}

function determineTransactionType(
  debitAccount: string,
  creditAccount: string,
): TransactionType | null {
  const isDebitBS = isBS(debitAccount);
  const isCreditBS = isBS(creditAccount);
  const isDebitPL = isPL(debitAccount);
  const isCreditPL = isPL(creditAccount);

  const isCashIncome = isDebitBS && isCreditPL && isCashEquivalent(debitAccount);
  const isCashExpense = isDebitPL && isCreditBS && isCashEquivalent(creditAccount);
  const isAccrualExpense = isDebitPL && isCreditBS;
  const isAccrualWithPLOnCreditSide = isDebitBS && isCreditPL;
  const isBetweenBalanceSheetAccounts = isDebitBS && isCreditBS;

  if (isCashIncome) {
    return "income";
  }
  if (isCashExpense) {
    return "expense";
  }
  if (isAccrualExpense) {
    return "expense";
  }
  if (isAccrualWithPLOnCreditSide) {
    return PL_CATEGORIES[creditAccount]?.type === "expense" ? "expense" : "income";
  }
  if (isBetweenBalanceSheetAccounts) {
    return "non_cash_journal";
  }

  return null;
}

export const JournalEntry = {
  classify: (debitAccount: string, creditAccount: string): JournalEntryClassification => ({
    transactionType: determineTransactionType(debitAccount, creditAccount),
    categoryKey: determineCategoryKey(debitAccount, creditAccount),
  }),

  isKnownAccount: (account: string): boolean => isPL(account) || isBS(account),

  toPreviewTransaction: (
    input: JournalEntry,
    politicalOrganizationId: string,
  ): PreviewTransaction => {
    const { transactionType, categoryKey } = JournalEntry.classify(
      input.debit.account,
      input.credit.account,
    );

    const errors: string[] = [];
    if (transactionType === null) {
      errors.push(
        `Invalid account combination: debit=${input.debit.account}, credit=${input.credit.account}`,
      );
    }
    if (input.transactionDate === null) {
      errors.push(`Invalid date format: ${input.rawTransactionDate}`);
    }
    if (input.debit.amount === null) {
      errors.push(`借方金額を解釈できません: "${input.debit.rawAmount}"`);
    }
    if (input.credit.amount === null) {
      errors.push(`貸方金額を解釈できません: "${input.credit.rawAmount}"`);
    }

    const transaction: PreviewTransaction = {
      political_organization_id: politicalOrganizationId,
      transaction_no: input.transactionNo,
      transaction_date: input.transactionDate ?? new Date(UNPARSED_DATE_PLACEHOLDER),
      transaction_type: transactionType,
      debit_account: input.debit.account,
      debit_sub_account: input.debit.subAccount,
      debit_amount: input.debit.amount ?? UNPARSED_AMOUNT_PLACEHOLDER,
      credit_account: input.credit.account,
      credit_sub_account: input.credit.subAccount,
      credit_amount: input.credit.amount ?? UNPARSED_AMOUNT_PLACEHOLDER,
      description: input.description,
      label: input.label,
      friendly_category: input.friendlyCategory,
      category_key: categoryKey,
      hash: "",
      status: errors.length > 0 ? "invalid" : "insert",
      errors,
    };
    transaction.hash = ImportedTransaction.generateHash(transaction);

    return transaction;
  },

  fromReturnedPreview: (
    returned: PreviewTransaction,
    politicalOrganizationId: string,
  ): PreviewTransaction =>
    JournalEntry.toPreviewTransaction(
      {
        transactionNo: returned.transaction_no,
        transactionDate: toValidDate(returned.transaction_date),
        rawTransactionDate: String(returned.transaction_date),
        debit: {
          account: returned.debit_account,
          subAccount: returned.debit_sub_account,
          amount: toValidAmount(returned.debit_amount),
          rawAmount: String(returned.debit_amount),
        },
        credit: {
          account: returned.credit_account,
          subAccount: returned.credit_sub_account,
          amount: toValidAmount(returned.credit_amount),
          rawAmount: String(returned.credit_amount),
        },
        description: returned.description,
        label: returned.label,
        friendlyCategory: returned.friendly_category,
      },
      politicalOrganizationId,
    ),
} as const;

function toValidDate(value: unknown): Date | null {
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date;
}

function toValidAmount(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) ? value : null;
}

import { ImportedTransaction } from "@/server/contexts/data-import/domain/models/imported-transaction";
import { JournalEntry } from "@/server/contexts/data-import/domain/models/journal-entry";
import type { PreviewTransaction } from "@/server/contexts/data-import/domain/models/preview-transaction";
import type { Transaction } from "@/shared/models/transaction";

export const TAG_REMOVED_DELETE_MESSAGE =
  "タグが外されたため削除されます（取引先・寄附者の紐付けも削除されます）";

export const TAG_REMOVED_CONFLICT_MESSAGE = "同じ取引Noに削除対象外の行があるため削除しません";

export class TransactionValidator {
  public validatePreviewTransactions(
    transactions: PreviewTransaction[],
    existingTransactions: Transaction[] = [],
  ): PreviewTransaction[] {
    const judged = transactions.map((transaction) =>
      this.validateSingleTransaction(transaction, existingTransactions),
    );
    return this.withoutConflictingDeletes(judged);
  }

  private withoutConflictingDeletes(transactions: PreviewTransaction[]): PreviewTransaction[] {
    const keyOf = (tx: PreviewTransaction) => {
      const key = ImportedTransaction.existingTransactionKey(tx);
      return `${key.politicalOrganizationId}:${key.financialYear}:${key.transactionNo}`;
    };
    const nonDeleteKeys = new Set(transactions.filter((tx) => tx.status !== "delete").map(keyOf));

    return transactions.map((tx) =>
      tx.status === "delete" && nonDeleteKeys.has(keyOf(tx))
        ? {
            ...tx,
            status: "invalid",
            errors: [TAG_REMOVED_CONFLICT_MESSAGE],
            existingTransactionId: undefined,
          }
        : tx,
    );
  }

  private validateSingleTransaction(
    transaction: PreviewTransaction,
    existingTransactions: Transaction[],
  ): PreviewTransaction {
    const conversionErrors = transaction.status === "invalid" ? transaction.errors : [];
    const validationErrors: string[] = [];

    const accountValidationErrors = this.validateAccounts(transaction);
    validationErrors.push(...accountValidationErrors);

    const categoryValidationError = this.validateFriendlyCategory(transaction);

    const isOnlyTagMissing =
      categoryValidationError !== null &&
      conversionErrors.length === 0 &&
      validationErrors.length === 0;
    if (isOnlyTagMissing) {
      const existing = ImportedTransaction.findExisting(transaction, existingTransactions);
      if (existing) {
        return {
          ...transaction,
          status: "delete",
          errors: [TAG_REMOVED_DELETE_MESSAGE],
          existingTransactionId: existing.id,
        };
      }
    }

    if (categoryValidationError) {
      validationErrors.push(categoryValidationError);
    }

    if (conversionErrors.length > 0 || validationErrors.length > 0) {
      return {
        ...transaction,
        status: "invalid",
        errors: [...conversionErrors, ...validationErrors],
      };
    }

    const duplicateByTransactionNo = ImportedTransaction.findExisting(
      transaction,
      existingTransactions,
    );

    if (!duplicateByTransactionNo) {
      return {
        ...transaction,
        status: "insert",
        errors: [],
      };
    }

    if (duplicateByTransactionNo.hash === transaction.hash) {
      return {
        ...transaction,
        status: "skip",
        errors: ["重複のためスキップされます"],
      };
    }

    return {
      ...transaction,
      status: "update",
      errors: [],
      existingTransactionId: duplicateByTransactionNo.id,
    };
  }

  private validateAccounts(transaction: PreviewTransaction): string[] {
    const errors: string[] = [];

    if (!JournalEntry.isKnownAccount(transaction.debit_account)) {
      errors.push(`無効な借方科目: "${transaction.debit_account}"`);
    }

    if (!JournalEntry.isKnownAccount(transaction.credit_account)) {
      errors.push(`無効な貸方科目: "${transaction.credit_account}"`);
    }

    return errors;
  }

  private validateFriendlyCategory(transaction: PreviewTransaction): string | null {
    const isNonCashJournal = transaction.transaction_type === "non_cash_journal";

    if (
      !isNonCashJournal &&
      (!transaction.friendly_category || transaction.friendly_category.trim() === "")
    ) {
      return "独自のカテゴリが設定されていません";
    }

    return null;
  }
}

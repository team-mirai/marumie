import type { ImportedTransaction } from "@/server/contexts/data-import/domain/models/imported-transaction";

export interface PreviewTransaction extends ImportedTransaction {
  status: "insert" | "update" | "invalid" | "skip" | "delete";
  errors: string[];
  existingTransactionId?: string;
}

export const PreviewTransaction = {
  isSaveable: (tx: PreviewTransaction): boolean =>
    (tx.status === "insert" || tx.status === "update") && tx.transaction_type !== null,

  isDeletable: (tx: PreviewTransaction): boolean =>
    tx.status === "delete" && Boolean(tx.existingTransactionId),
} as const;

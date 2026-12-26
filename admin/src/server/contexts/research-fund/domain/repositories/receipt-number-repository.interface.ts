import type {
  ReceiptNumberAssignment,
  ReceiptNumberingDocument,
} from "@/server/contexts/research-fund/domain/models/receipt-number";

export interface ReceiptNumberRepository {
  listNumberingDocuments(bookId: string): Promise<ReceiptNumberingDocument[]>;
  assign(bookId: string, assignments: readonly ReceiptNumberAssignment[]): Promise<void>;
}

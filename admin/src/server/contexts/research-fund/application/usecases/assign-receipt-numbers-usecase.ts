import "server-only";
import { planReceiptNumbers } from "@/server/contexts/research-fund/domain/models/receipt-number";
import type { ReceiptNumberRepository } from "@/server/contexts/research-fund/domain/repositories/receipt-number-repository.interface";

export class AssignReceiptNumbersUsecase {
  constructor(private repository: ReceiptNumberRepository) {}
  async execute(bookId: string) {
    const assignments = planReceiptNumbers(await this.repository.listNumberingDocuments(bookId));
    if (assignments.length > 0) await this.repository.assign(bookId, assignments);
    return { assigned: assignments.length };
  }
}

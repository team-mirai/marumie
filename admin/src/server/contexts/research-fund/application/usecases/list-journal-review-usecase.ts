import "server-only";
import { findDuplicateDocuments } from "@/server/contexts/research-fund/domain/models/duplicate-document";
import { sortPayees } from "@/server/contexts/research-fund/domain/models/payee";
import type { DuplicateDocumentRepository } from "@/server/contexts/research-fund/domain/repositories/duplicate-document-repository.interface";
import type { JournalReviewRepository } from "@/server/contexts/research-fund/domain/repositories/journal-review-repository.interface";
import type { PayeeRepository } from "@/server/contexts/research-fund/domain/repositories/payee-repository.interface";

export class ListJournalReviewUsecase {
  constructor(
    private repository: JournalReviewRepository,
    private payeeRepository: PayeeRepository,
    private duplicateDocumentRepository: DuplicateDocumentRepository,
  ) {}
  async execute(bookId: string) {
    const politicianId = await this.repository.politicianId(bookId);
    return {
      entries: await this.repository.list(bookId),
      accounts: (await this.repository.accounts()).filter((a) => a.type === "expense"),
      legalCategoryOverrideAllowed: await this.repository.legalCategoryOverrideAllowed(bookId),
      advancers: await this.repository.advancers(bookId),
      payees:
        politicianId === null
          ? []
          : sortPayees(await this.payeeRepository.list(politicianId, bookId)),
      duplicates: findDuplicateDocuments(
        await this.duplicateDocumentRepository.listScannedDocuments(bookId),
      ),
    };
  }
}

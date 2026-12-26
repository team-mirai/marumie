import "server-only";
import { acceptJournalEntry } from "@/server/contexts/research-fund/application/services/journal-review-targets";
import { JournalOperation } from "@/server/contexts/research-fund/domain/models/journal-operation";
import type { JournalReviewRepository } from "@/server/contexts/research-fund/domain/repositories/journal-review-repository.interface";

export class RevertJournalEntryToDraftUsecase {
  constructor(private repository: JournalReviewRepository) {}
  async execute(bookId: string, id: string, updatedAt: string) {
    const entry = await acceptJournalEntry(
      this.repository,
      bookId,
      id,
      updatedAt,
      JournalOperation.revertToDraft,
    );
    await this.repository.revertToDraft(bookId, entry);
  }
}

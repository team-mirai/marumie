import "server-only";
import { invalidateWebappCache } from "@/server/contexts/shared/application/services/invalidate-webapp-cache";
import { acceptJournalEntry } from "@/server/contexts/research-fund/application/services/journal-review-targets";
import { JournalOperation } from "@/server/contexts/research-fund/domain/models/journal-operation";
import type { JournalReviewRepository } from "@/server/contexts/research-fund/domain/repositories/journal-review-repository.interface";
import type { ICacheInvalidator } from "@/server/contexts/shared/domain/services/cache-invalidator.interface";

export class UnpublishJournalEntryUsecase {
  constructor(
    private repository: JournalReviewRepository,
    private cacheInvalidator: ICacheInvalidator,
  ) {}
  async execute(bookId: string, id: string, updatedAt: string) {
    const entry = await acceptJournalEntry(
      this.repository,
      bookId,
      id,
      updatedAt,
      JournalOperation.unpublish,
    );
    await this.repository.unpublish(bookId, entry);
    return { cacheWarning: await invalidateWebappCache(this.cacheInvalidator) };
  }
}

import "server-only";
import {
  acceptJournalEntries,
  type JournalTarget,
} from "@/server/contexts/research-fund/application/services/journal-review-targets";
import { JournalOperation } from "@/server/contexts/research-fund/domain/models/journal-operation";
import type { JournalReviewRepository } from "@/server/contexts/research-fund/domain/repositories/journal-review-repository.interface";

export class DiscardJournalEntriesUsecase {
  constructor(private repository: JournalReviewRepository) {}
  async execute(bookId: string, targets: readonly JournalTarget[]) {
    const { accepted: discarding } = await acceptJournalEntries(
      this.repository,
      bookId,
      targets,
      JournalOperation.discard,
      {
        action: "破棄する",
        cannot: "破棄できない",
        notDone: "破棄しませんでした",
      },
    );
    await this.repository.discardMany(bookId, discarding);
    return { discarded: discarding.length };
  }
}

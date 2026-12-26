import "server-only";
import { acceptJournalEntry } from "@/server/contexts/research-fund/application/services/journal-review-targets";
import { JournalOperation } from "@/server/contexts/research-fund/domain/models/journal-operation";
import { LegalCategoryOverridePolicy } from "@/server/contexts/research-fund/domain/models/legal-category-override";
import {
  JournalReviewError,
  type JournalEdit,
} from "@/server/contexts/research-fund/domain/models/journal-review";
import type { JournalReviewRepository } from "@/server/contexts/research-fund/domain/repositories/journal-review-repository.interface";
import { buildJournalEditWrite } from "@/server/contexts/research-fund/domain/services/journal-edit-builder";

export class SaveJournalEntryUsecase {
  constructor(private repository: JournalReviewRepository) {}
  async execute(
    bookId: string,
    id: string,
    updatedAt: string,
    input: JournalEdit,
    approve: boolean,
  ) {
    const entry = await acceptJournalEntry(
      this.repository,
      bookId,
      id,
      updatedAt,
      (found) =>
        JournalOperation.edit(found, input.amount, input.accountKey) ??
        (approve ? JournalOperation.approve(found, input.accountKey) : null),
    );
    const [year, termStart, accounts] = await Promise.all([
      this.repository.year(bookId),
      this.repository.termStart(bookId),
      this.repository.accounts(),
    ]);
    const overrideRejection = LegalCategoryOverridePolicy.accountChangeRejection(
      entry.legalCategoryOverride,
      accounts.find((a) => a.key === input.accountKey)?.legalCategoryKey ?? null,
    );
    if (overrideRejection) throw new JournalReviewError(overrideRejection);
    const write = buildJournalEditWrite({ entry, raw: input, approve, year, termStart, accounts });
    if (write.status === "invalid") throw new JournalReviewError(write.errors[0].message);
    return this.repository.update(bookId, entry, write.value);
  }
}

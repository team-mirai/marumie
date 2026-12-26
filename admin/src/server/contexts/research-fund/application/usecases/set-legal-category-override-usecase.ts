import "server-only";
import { acceptJournalEntry } from "@/server/contexts/research-fund/application/services/journal-review-targets";
import { JournalReviewError } from "@/server/contexts/research-fund/domain/models/journal-review";
import {
  type LegalCategoryOverrideInput,
  LegalCategoryOverridePolicy,
} from "@/server/contexts/research-fund/domain/models/legal-category-override";
import type { JournalReviewRepository } from "@/server/contexts/research-fund/domain/repositories/journal-review-repository.interface";
import { buildLegalCategoryCatalog } from "@/shared/research-fund/legal-category";

export class SetLegalCategoryOverrideUsecase {
  constructor(private repository: JournalReviewRepository) {}
  async execute(
    bookId: string,
    id: string,
    updatedAt: string,
    input: LegalCategoryOverrideInput | null,
    userId: string,
  ) {
    const allowed = await this.repository.legalCategoryOverrideAllowed(bookId);
    const entry = await acceptJournalEntry(this.repository, bookId, id, updatedAt, (found) => {
      const rejection = LegalCategoryOverridePolicy.entryRejection(found, allowed);
      return rejection ? { one: rejection, many: rejection } : null;
    });
    if (input === null) {
      const rejection = LegalCategoryOverridePolicy.removalRejection(entry.legalCategoryOverride);
      if (rejection) throw new JournalReviewError(rejection);
      return this.repository.setLegalCategoryOverride(bookId, entry, null, userId);
    }
    const accounts = await this.repository.accounts();
    const account = accounts.find((a) => a.key === entry.accountKey);
    const validation = LegalCategoryOverridePolicy.validate(
      input,
      account?.legalCategoryKey ?? null,
      buildLegalCategoryCatalog(accounts),
    );
    if (validation.status === "invalid") throw new JournalReviewError(validation.errors[0].message);
    return this.repository.setLegalCategoryOverride(bookId, entry, validation.value, userId);
  }
}

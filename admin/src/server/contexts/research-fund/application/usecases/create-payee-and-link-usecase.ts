import "server-only";
import type { JournalTarget } from "@/server/contexts/research-fund/application/services/journal-review-targets";
import { acceptPayeeLinkTargets } from "@/server/contexts/research-fund/application/services/payee-link-targets";
import { JournalReviewError } from "@/server/contexts/research-fund/domain/models/journal-review";
import {
  validatePayeeInput,
  type PayeeFormInput,
} from "@/server/contexts/research-fund/domain/models/payee";
import type { JournalReviewRepository } from "@/server/contexts/research-fund/domain/repositories/journal-review-repository.interface";

export class CreatePayeeAndLinkUsecase {
  constructor(private repository: JournalReviewRepository) {}

  async execute(bookId: string, targets: readonly JournalTarget[], input: PayeeFormInput) {
    const validated = validatePayeeInput(input);
    if (validated.status === "invalid") throw new JournalReviewError(validated.errors[0].message);
    const { politicianId, accepted } = await acceptPayeeLinkTargets(
      this.repository,
      bookId,
      targets,
    );
    const payee = await this.repository.createPayeeAndSetPayee(
      bookId,
      accepted,
      politicianId,
      validated.value,
    );
    return { updated: accepted.length, payee };
  }
}

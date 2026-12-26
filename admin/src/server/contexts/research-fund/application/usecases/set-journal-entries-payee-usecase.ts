import "server-only";
import type { JournalTarget } from "@/server/contexts/research-fund/application/services/journal-review-targets";
import { acceptPayeeLinkTargets } from "@/server/contexts/research-fund/application/services/payee-link-targets";
import { isBigIntId } from "@/server/contexts/research-fund/domain/models/entity-id";
import { JournalReviewError } from "@/server/contexts/research-fund/domain/models/journal-review";
import {
  payeeAccessRejection,
  type Payee,
} from "@/server/contexts/research-fund/domain/models/payee";
import type { JournalReviewRepository } from "@/server/contexts/research-fund/domain/repositories/journal-review-repository.interface";
import type { PayeeRepository } from "@/server/contexts/research-fund/domain/repositories/payee-repository.interface";

export class SetJournalEntriesPayeeUsecase {
  constructor(
    private repository: JournalReviewRepository,
    private payeeRepository: PayeeRepository,
  ) {}

  async execute(bookId: string, targets: readonly JournalTarget[], payeeId: string | null) {
    if (payeeId !== null && !isBigIntId(payeeId))
      throw new JournalReviewError("支払先IDが不正です");
    const { politicianId, accepted } = await acceptPayeeLinkTargets(
      this.repository,
      bookId,
      targets,
    );
    let payee: Payee | null = null;
    if (payeeId !== null) {
      payee = await this.payeeRepository.find(politicianId, payeeId);
      const rejection = payeeAccessRejection(payee, politicianId);
      if (rejection) throw new JournalReviewError(rejection);
    }
    await this.repository.setPayee(bookId, accepted, payeeId);
    return { updated: accepted.length, payee };
  }
}

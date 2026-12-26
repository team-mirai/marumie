import "server-only";

import type { IReportTransactionRepository } from "@/server/contexts/report/domain/repositories/report-transaction-repository.interface";
import {
  PersonalDonationSection,
  type PersonalDonationSection as PersonalDonationSectionInterface,
} from "@/server/contexts/report/domain/models/donation-transaction";

export interface DonationAssemblerInput {
  politicalOrganizationId: string;
  financialYear: number;
}

interface DonationData {
  personalDonations: PersonalDonationSectionInterface;
}

export class DonationAssembler {
  constructor(private repository: IReportTransactionRepository) {}

  async assemble(input: DonationAssemblerInput): Promise<DonationData> {
    const filters = {
      politicalOrganizationId: input.politicalOrganizationId,
      financialYear: input.financialYear,
    };

    const personalDonationTransactions =
      await this.repository.findPersonalDonationTransactions(filters);

    return {
      personalDonations: PersonalDonationSection.fromTransactions(personalDonationTransactions),
    };
  }
}

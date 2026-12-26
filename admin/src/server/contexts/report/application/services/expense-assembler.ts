import "server-only";

import type { IReportTransactionRepository } from "@/server/contexts/report/domain/repositories/report-transaction-repository.interface";
import {
  AdvertisingExpenseSection,
  DonationGrantExpenseSection,
  ElectionExpenseSection,
  FundraisingPartyExpenseSection,
  OfficeExpenseSection,
  OrganizationExpenseSection,
  OtherBusinessExpenseSection,
  OtherPoliticalExpenseSection,
  PersonnelExpenseSection,
  PublicationExpenseSection,
  ResearchExpenseSection,
  SuppliesExpenseSection,
  GrantExpenditureSource,
  UtilityExpenseSection,
} from "@/server/contexts/report/domain/models/expense-transaction";
import { GrantExpenditureSection } from "@/server/contexts/report/domain/models/grant-expenditure";
import type { ExpenseData } from "@/server/contexts/report/domain/models/report-data";

export interface ExpenseAssemblerInput {
  politicalOrganizationId: string;
  financialYear: number;
}

export class ExpenseAssembler {
  constructor(private repository: IReportTransactionRepository) {}

  async assemble(input: ExpenseAssemblerInput): Promise<ExpenseData> {
    const filters = {
      politicalOrganizationId: input.politicalOrganizationId,
      financialYear: input.financialYear,
    };

    const [
      utilityTransactions,
      suppliesTransactions,
      officeTransactions,
      organizationTransactions,
      electionTransactions,
      publicationTransactions,
      advertisingTransactions,
      fundraisingPartyTransactions,
      otherBusinessTransactions,
      researchTransactions,
      donationGrantTransactions,
      otherPoliticalTransactions,
      personnelTransactions,
    ] = await Promise.all([
      this.repository.findUtilityExpenseTransactions(filters),
      this.repository.findSuppliesExpenseTransactions(filters),
      this.repository.findOfficeExpenseTransactions(filters),
      this.repository.findOrganizationExpenseTransactions(filters),
      this.repository.findElectionExpenseTransactions(filters),
      this.repository.findPublicationExpenseTransactions(filters),
      this.repository.findAdvertisingExpenseTransactions(filters),
      this.repository.findFundraisingPartyExpenseTransactions(filters),
      this.repository.findOtherBusinessExpenseTransactions(filters),
      this.repository.findResearchExpenseTransactions(filters),
      this.repository.findDonationGrantExpenseTransactions(filters),
      this.repository.findOtherPoliticalExpenseTransactions(filters),
      this.repository.findPersonnelExpenseTransactions(filters),
    ]);

    const utilityExpenses = UtilityExpenseSection.fromTransactions(utilityTransactions);
    const suppliesExpenses = SuppliesExpenseSection.fromTransactions(suppliesTransactions);
    const officeExpenses = OfficeExpenseSection.fromTransactions(officeTransactions);
    const organizationExpenses =
      OrganizationExpenseSection.fromTransactions(organizationTransactions);
    const electionExpenses = ElectionExpenseSection.fromTransactions(electionTransactions);
    const publicationExpenses = PublicationExpenseSection.fromTransactions(publicationTransactions);
    const advertisingExpenses = AdvertisingExpenseSection.fromTransactions(advertisingTransactions);
    const fundraisingPartyExpenses = FundraisingPartyExpenseSection.fromTransactions(
      fundraisingPartyTransactions,
    );
    const otherBusinessExpenses =
      OtherBusinessExpenseSection.fromTransactions(otherBusinessTransactions);
    const researchExpenses = ResearchExpenseSection.fromTransactions(researchTransactions);
    const donationGrantExpenses =
      DonationGrantExpenseSection.fromTransactions(donationGrantTransactions);
    const otherPoliticalExpenses = OtherPoliticalExpenseSection.fromTransactions(
      otherPoliticalTransactions,
    );

    const regular = GrantExpenditureSource.fromRegularExpenseTransactions;
    const political = GrantExpenditureSource.fromPoliticalActivityTransactions;
    const grantExpenditures = GrantExpenditureSection.fromExpenseSections({
      utilityExpenses: regular(utilityTransactions),
      suppliesExpenses: regular(suppliesTransactions),
      officeExpenses: regular(officeTransactions),
      organizationExpenses: political(organizationTransactions),
      electionExpenses: political(electionTransactions),
      publicationExpenses: political(publicationTransactions),
      advertisingExpenses: political(advertisingTransactions),
      fundraisingPartyExpenses: political(fundraisingPartyTransactions),
      otherBusinessExpenses: political(otherBusinessTransactions),
      researchExpenses: political(researchTransactions),
      donationGrantExpenses: political(donationGrantTransactions),
      otherPoliticalExpenses: political(otherPoliticalTransactions),
    });

    return {
      personnelExpenses: PersonnelExpenseSection.fromTransactions(personnelTransactions),
      utilityExpenses,
      suppliesExpenses,
      officeExpenses,
      organizationExpenses,
      electionExpenses,
      publicationExpenses,
      advertisingExpenses,
      fundraisingPartyExpenses,
      otherBusinessExpenses,
      researchExpenses,
      donationGrantExpenses,
      otherPoliticalExpenses,
      grantExpenditures,
    };
  }
}

import type { PersonalDonationTransaction } from "@/server/contexts/report/domain/models/donation-transaction";
import type {
  AdvertisingExpenseTransaction,
  DonationGrantExpenseTransaction,
  ElectionExpenseTransaction,
  FundraisingPartyExpenseTransaction,
  OfficeExpenseTransaction,
  OrganizationExpenseTransaction,
  OtherBusinessExpenseTransaction,
  OtherPoliticalExpenseTransaction,
  PersonnelExpenseTransaction,
  PublicationExpenseTransaction,
  ResearchExpenseTransaction,
  SuppliesExpenseTransaction,
  UtilityExpenseTransaction,
} from "@/server/contexts/report/domain/models/expense-transaction";
import type {
  BusinessIncomeTransaction,
  GrantIncomeTransaction,
  LoanIncomeTransaction,
  OtherIncomeTransaction,
} from "@/server/contexts/report/domain/models/income-transaction";
import type {
  TransactionWithCounterpart,
  TransactionWithCounterpartFilters,
  TransactionWithCounterpartResult,
  TransactionByCounterpartFilters,
} from "@/server/contexts/report/domain/models/transaction-with-counterpart";

export interface TransactionFilters {
  politicalOrganizationId: string;
  financialYear: number;
}

export interface ITransactionWithCounterpartRepository {
  findTransactionsWithCounterparts(
    filters: TransactionWithCounterpartFilters,
  ): Promise<TransactionWithCounterpartResult>;

  findByCounterpart(
    filters: TransactionByCounterpartFilters,
  ): Promise<TransactionWithCounterpartResult>;

  existsById(id: bigint): Promise<boolean>;

  findExistingIds(ids: bigint[]): Promise<bigint[]>;

  findByIdWithCounterpart(id: bigint): Promise<TransactionWithCounterpart | null>;

  updateGrantExpenditureFlag(id: bigint, isGrantExpenditure: boolean): Promise<void>;
}

export interface IReportTransactionRepository extends ITransactionWithCounterpartRepository {
  findPersonalDonationTransactions(
    filters: TransactionFilters,
  ): Promise<PersonalDonationTransaction[]>;

  findBusinessIncomeTransactions(filters: TransactionFilters): Promise<BusinessIncomeTransaction[]>;

  findLoanIncomeTransactions(filters: TransactionFilters): Promise<LoanIncomeTransaction[]>;

  findGrantIncomeTransactions(filters: TransactionFilters): Promise<GrantIncomeTransaction[]>;

  findOtherIncomeTransactions(filters: TransactionFilters): Promise<OtherIncomeTransaction[]>;

  findUtilityExpenseTransactions(filters: TransactionFilters): Promise<UtilityExpenseTransaction[]>;

  findSuppliesExpenseTransactions(
    filters: TransactionFilters,
  ): Promise<SuppliesExpenseTransaction[]>;

  findOfficeExpenseTransactions(filters: TransactionFilters): Promise<OfficeExpenseTransaction[]>;

  findOrganizationExpenseTransactions(
    filters: TransactionFilters,
  ): Promise<OrganizationExpenseTransaction[]>;

  findElectionExpenseTransactions(
    filters: TransactionFilters,
  ): Promise<ElectionExpenseTransaction[]>;

  findPublicationExpenseTransactions(
    filters: TransactionFilters,
  ): Promise<PublicationExpenseTransaction[]>;

  findAdvertisingExpenseTransactions(
    filters: TransactionFilters,
  ): Promise<AdvertisingExpenseTransaction[]>;

  findFundraisingPartyExpenseTransactions(
    filters: TransactionFilters,
  ): Promise<FundraisingPartyExpenseTransaction[]>;

  findOtherBusinessExpenseTransactions(
    filters: TransactionFilters,
  ): Promise<OtherBusinessExpenseTransaction[]>;

  findResearchExpenseTransactions(
    filters: TransactionFilters,
  ): Promise<ResearchExpenseTransaction[]>;

  findDonationGrantExpenseTransactions(
    filters: TransactionFilters,
  ): Promise<DonationGrantExpenseTransaction[]>;

  findOtherPoliticalExpenseTransactions(
    filters: TransactionFilters,
  ): Promise<OtherPoliticalExpenseTransaction[]>;

  findPersonnelExpenseTransactions(
    filters: TransactionFilters,
  ): Promise<PersonnelExpenseTransaction[]>;

  findTransactionsWithCounterparts(
    filters: TransactionWithCounterpartFilters,
  ): Promise<TransactionWithCounterpartResult>;
}

export type {
  PersonalDonationTransaction,
  BusinessIncomeTransaction,
  GrantIncomeTransaction,
  LoanIncomeTransaction,
  OtherIncomeTransaction,
  UtilityExpenseTransaction,
  SuppliesExpenseTransaction,
  OfficeExpenseTransaction,
  OrganizationExpenseTransaction,
  ElectionExpenseTransaction,
  PublicationExpenseTransaction,
  AdvertisingExpenseTransaction,
  FundraisingPartyExpenseTransaction,
  OtherBusinessExpenseTransaction,
  ResearchExpenseTransaction,
  DonationGrantExpenseTransaction,
  OtherPoliticalExpenseTransaction,
  PersonnelExpenseTransaction,
  TransactionWithCounterpartFilters,
  TransactionWithCounterpartResult,
  TransactionByCounterpartFilters,
};

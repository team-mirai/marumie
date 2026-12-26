import type { MonthlyAccountTotal } from "@/server/contexts/public-finance/domain/models/monthly-account-total";

export interface IMonthlyAggregationRepository {
  getCreditTotalsByOrganizationIds(
    organizationIds: string[],
    financialYear: number,
  ): Promise<MonthlyAccountTotal[]>;

  getDebitTotalsByOrganizationIds(
    organizationIds: string[],
    financialYear: number,
  ): Promise<MonthlyAccountTotal[]>;
}

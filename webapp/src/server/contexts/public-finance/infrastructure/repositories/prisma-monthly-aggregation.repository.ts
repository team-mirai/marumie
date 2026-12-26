import "server-only";

import { Prisma, type PrismaClient } from "@prisma/client";
import type { MonthlyAccountTotal } from "@/server/contexts/public-finance/domain/models/monthly-account-total";
import type { IMonthlyAggregationRepository } from "@/server/contexts/public-finance/domain/repositories/monthly-aggregation-repository.interface";

export class PrismaMonthlyAggregationRepository implements IMonthlyAggregationRepository {
  constructor(private prisma: PrismaClient) {}

  async getCreditTotalsByOrganizationIds(
    organizationIds: string[],
    financialYear: number,
  ): Promise<MonthlyAccountTotal[]> {
    const organizationIdsBigInt = organizationIds.map((id) => BigInt(id));

    const results = await this.prisma.$queryRaw<
      Array<{ year: bigint; month: bigint; account: string | null; total_amount: number }>
    >`
      SELECT
        EXTRACT(YEAR FROM transaction_date) as year,
        EXTRACT(MONTH FROM transaction_date) as month,
        credit_account as account,
        SUM(credit_amount) as total_amount
      FROM transactions
      WHERE political_organization_id IN (${Prisma.join(organizationIdsBigInt)})
        AND financial_year = ${financialYear}
        AND transaction_type IN ('income', 'expense')
      GROUP BY EXTRACT(YEAR FROM transaction_date), EXTRACT(MONTH FROM transaction_date), credit_account
      ORDER BY year, month
    `;

    return results.map(toMonthlyAccountTotal);
  }

  async getDebitTotalsByOrganizationIds(
    organizationIds: string[],
    financialYear: number,
  ): Promise<MonthlyAccountTotal[]> {
    const organizationIdsBigInt = organizationIds.map((id) => BigInt(id));

    const results = await this.prisma.$queryRaw<
      Array<{ year: bigint; month: bigint; account: string | null; total_amount: number }>
    >`
      SELECT
        EXTRACT(YEAR FROM transaction_date) as year,
        EXTRACT(MONTH FROM transaction_date) as month,
        debit_account as account,
        SUM(debit_amount) as total_amount
      FROM transactions
      WHERE political_organization_id IN (${Prisma.join(organizationIdsBigInt)})
        AND financial_year = ${financialYear}
        AND transaction_type IN ('income', 'expense')
      GROUP BY EXTRACT(YEAR FROM transaction_date), EXTRACT(MONTH FROM transaction_date), debit_account
      ORDER BY year, month
    `;

    return results.map(toMonthlyAccountTotal);
  }
}

function toMonthlyAccountTotal(item: {
  year: bigint;
  month: bigint;
  account: string | null;
  total_amount: number;
}): MonthlyAccountTotal {
  return {
    year: Number(item.year),
    month: Number(item.month),
    account: item.account || "",
    amount: Number(item.total_amount || 0),
  };
}

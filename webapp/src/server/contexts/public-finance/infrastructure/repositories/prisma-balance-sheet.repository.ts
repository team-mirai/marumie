import "server-only";

import type { PrismaClient } from "@prisma/client";
import {
  PL_CATEGORIES,
  BS_CATEGORIES,
  RECEIVABLE_ACCOUNTS,
} from "@/shared/accounting/account-category";
import type { IBalanceSheetRepository } from "@/server/contexts/public-finance/domain/repositories/balance-sheet-repository.interface";

const ACCOUNT_NAMES = {
  LOAN: (() => {
    const loan = Object.keys(PL_CATEGORIES).find((key) => PL_CATEGORIES[key].key === "loans");
    if (!loan) {
      throw new Error("PL_CATEGORIES does not contain 'loans' key");
    }
    return loan;
  })(),
} as const;

const LIABILITY_ACCOUNTS = Object.keys(BS_CATEGORIES).filter(
  (account) => BS_CATEGORIES[account].type === "liability",
);

const RECEIVABLE_ACCOUNT_LIST = Array.from(RECEIVABLE_ACCOUNTS);

export class PrismaBalanceSheetRepository implements IBalanceSheetRepository {
  constructor(private prisma: PrismaClient) {}

  async getCashBalance(organizationIds: string[], asOfFinancialYear: number): Promise<number> {
    if (organizationIds.length === 0) {
      return 0;
    }

    const result = await this.prisma.$queryRaw<
      Array<{
        total_balance: string;
      }>
    >`
      SELECT COALESCE(SUM(latest_balances.balance), 0)::text as total_balance
      FROM (
        SELECT DISTINCT ON (political_organization_id)
          balance
        FROM balance_snapshots
        WHERE political_organization_id = ANY(${organizationIds.map((id) => BigInt(id))})
          AND EXTRACT(YEAR FROM snapshot_date) <= ${asOfFinancialYear}
        ORDER BY political_organization_id, snapshot_date DESC, updated_at DESC
      ) as latest_balances
    `;

    return Number(result[0]?.total_balance || 0);
  }

  async getReceivables(organizationIds: string[], asOfFinancialYear: number): Promise<number> {
    if (RECEIVABLE_ACCOUNT_LIST.length === 0) {
      return 0;
    }

    const { debitTotal, creditTotal } = await this.sumDebitAndCredit(
      organizationIds,
      RECEIVABLE_ACCOUNT_LIST,
      { lte: asOfFinancialYear },
    );

    return debitTotal - creditTotal;
  }

  async getBorrowingIncome(organizationIds: string[], asOfFinancialYear: number): Promise<number> {
    const result = await this.prisma.transaction.aggregate({
      _sum: {
        creditAmount: true,
      },
      where: {
        politicalOrganizationId: {
          in: organizationIds.map((id) => BigInt(id)),
        },
        creditAccount: ACCOUNT_NAMES.LOAN,
        transactionType: "income",
        financialYear: { lte: asOfFinancialYear },
      },
    });

    return Number(result._sum.creditAmount) || 0;
  }

  async getBorrowingExpense(organizationIds: string[], asOfFinancialYear: number): Promise<number> {
    const result = await this.prisma.transaction.aggregate({
      _sum: {
        debitAmount: true,
      },
      where: {
        politicalOrganizationId: {
          in: organizationIds.map((id) => BigInt(id)),
        },
        debitAccount: ACCOUNT_NAMES.LOAN,
        transactionType: "expense",
        financialYear: { lte: asOfFinancialYear },
      },
    });

    return Number(result._sum.debitAmount) || 0;
  }

  async getCurrentLiabilities(organizationIds: string[], financialYear: number): Promise<number> {
    if (LIABILITY_ACCOUNTS.length === 0) {
      return 0;
    }

    const { debitTotal, creditTotal } = await this.sumDebitAndCredit(
      organizationIds,
      LIABILITY_ACCOUNTS,
      financialYear,
    );

    return creditTotal - debitTotal;
  }

  async getCurrentLiabilitiesBalance(
    organizationIds: string[],
    asOfFinancialYear: number,
  ): Promise<number> {
    if (LIABILITY_ACCOUNTS.length === 0) {
      return 0;
    }

    const { debitTotal, creditTotal } = await this.sumDebitAndCredit(
      organizationIds,
      LIABILITY_ACCOUNTS,
      { lte: asOfFinancialYear },
    );

    return creditTotal - debitTotal;
  }

  private async sumDebitAndCredit(
    organizationIds: string[],
    accounts: string[],
    financialYear: number | { lte: number },
  ): Promise<{ debitTotal: number; creditTotal: number }> {
    const orgIds = organizationIds.map((id) => BigInt(id));

    const debitResult = await this.prisma.transaction.aggregate({
      _sum: {
        debitAmount: true,
      },
      where: {
        politicalOrganizationId: {
          in: orgIds,
        },
        debitAccount: {
          in: accounts,
        },
        financialYear,
      },
    });

    const creditResult = await this.prisma.transaction.aggregate({
      _sum: {
        creditAmount: true,
      },
      where: {
        politicalOrganizationId: {
          in: orgIds,
        },
        creditAccount: {
          in: accounts,
        },
        financialYear,
      },
    });

    return {
      debitTotal: Number(debitResult._sum.debitAmount) || 0,
      creditTotal: Number(creditResult._sum.creditAmount) || 0,
    };
  }
}

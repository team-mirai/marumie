import {
  type BalanceInfo,
  CategoryAggregation,
} from "@/server/contexts/public-finance/domain/models/category-aggregation";

export interface FinancialSummary {
  income: number;
  expense: number;
  balance: number;
}

export const FinancialSummary = {
  calculate(aggregation: CategoryAggregation, balance: BalanceInfo): FinancialSummary {
    const incomeItems = CategoryAggregation.dropNonPositiveItems(aggregation).income;
    const previousYearBalance = Math.max(balance.previousYearBalance, 0);
    const income =
      incomeItems.reduce((sum, item) => sum + item.totalAmount, 0) + previousYearBalance;

    const cashBalance =
      balance.currentYearBalance > 0
        ? Math.max(balance.currentYearBalance, balance.liabilityBalance)
        : 0;

    return { income, expense: income - cashBalance, balance: cashBalance };
  },
};

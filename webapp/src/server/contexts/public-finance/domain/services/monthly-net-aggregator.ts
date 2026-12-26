import type { MonthlyAccountTotal } from "@/server/contexts/public-finance/domain/models/monthly-account-total";
import {
  type MonthlyAggregation,
  formatYearMonth,
} from "@/server/contexts/public-finance/domain/models/monthly-aggregation";
import { buildNetCategoryAggregation } from "@/server/contexts/public-finance/domain/services/net-category-aggregator";

export function aggregateFromAccountTotals(
  creditTotals: MonthlyAccountTotal[],
  debitTotals: MonthlyAccountTotal[],
  financialYear: number,
): MonthlyAggregation[] {
  const monthly: MonthlyAggregation[] = [];

  for (let month = 1; month <= 12; month++) {
    const isSameMonth = (item: MonthlyAccountTotal) =>
      item.year === financialYear && item.month === month;
    const { income, expense } = buildNetCategoryAggregation(
      creditTotals.filter(isSameMonth),
      debitTotals.filter(isSameMonth),
    );

    monthly.push({
      yearMonth: formatYearMonth(financialYear, month),
      income: sumTotalAmount(income),
      expense: sumTotalAmount(expense),
    });
  }

  return monthly.sort((a, b) => a.yearMonth.localeCompare(b.yearMonth));
}

function sumTotalAmount(items: { totalAmount: number }[]): number {
  return items.reduce((sum, item) => sum + item.totalAmount, 0);
}

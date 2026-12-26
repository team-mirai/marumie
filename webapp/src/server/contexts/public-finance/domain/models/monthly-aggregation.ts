export interface MonthlyAggregation {
  yearMonth: string;
  income: number;
  expense: number;
}

export function isValidYearMonthFormat(yearMonth: string): boolean {
  const pattern = /^\d{4}-(0[1-9]|1[0-2])$/;
  return pattern.test(yearMonth);
}

export function calculateBalance(aggregation: MonthlyAggregation): number {
  return aggregation.income - aggregation.expense;
}

export function formatYearMonth(year: number, month: number): string {
  return `${year}-${month.toString().padStart(2, "0")}`;
}

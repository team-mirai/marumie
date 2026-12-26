import { currentYearInJst } from "@/shared/date/jst";

export function getBalanceSheetAsOf(
  financialYear: number,
  updatedAt: string,
  now: Date = new Date(),
): string {
  if (financialYear >= currentYearInJst(now)) {
    return updatedAt;
  }

  return `${financialYear}.12.31時点`;
}

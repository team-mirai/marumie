import type { ResearchFundMonthView } from "@/server/contexts/research-fund/domain/models/research-fund-page";
import type { ResearchFundAggregation } from "@/shared/research-fund/aggregation";

export function buildMonthlyViews(
  monthly: ResearchFundAggregation["monthly"],
  financialYear: number,
  publishedThrough: string | null,
): ResearchFundMonthView[] {
  const totals = new Map(monthly.map((total) => [total.month, total]));
  const publishedThroughMonth = publishedThrough?.slice(0, 7) ?? null;

  return Array.from({ length: 12 }, (_, index) => {
    const month = `${financialYear}-${String(index + 1).padStart(2, "0")}`;
    const total = totals.get(month);
    const published = publishedThroughMonth !== null && month <= publishedThroughMonth;
    return {
      month,
      granted: published ? (total?.granted ?? 0) : 0,
      spent: published ? (total?.spent ?? 0) : 0,
      published,
    };
  });
}

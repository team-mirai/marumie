import type { ResearchFundAggregation } from "@/shared/research-fund/aggregation";

function yen(amount: number): string {
  return `¥${amount.toLocaleString("ja-JP")}`;
}

function signed(diff: number): string {
  return `${diff < 0 ? "−" : "+"}${yen(Math.abs(diff))}`;
}

export function describePublishDelta(
  before: ResearchFundAggregation,
  after: ResearchFundAggregation,
): string | null {
  const previous = new Map(
    before.categories.map((category) => [category.key, category.totalAmount]),
  );
  const parts = after.categories
    .filter((category) => category.kind !== "unused")
    .map((category) => ({
      label: category.label,
      diff: category.totalAmount - (previous.get(category.key) ?? 0),
    }))
    .filter((entry) => entry.diff !== 0)
    .sort((a, b) => b.diff - a.diff)
    .map((entry) => `${entry.label} ${signed(entry.diff)}`);
  const unused = after.unused - before.unused;
  if (unused !== 0) parts.push(`未使用 ${signed(unused)}`);
  return parts.length === 0 ? null : `公開すると：${parts.join("・")}`;
}

type PublishSelection = "none" | "some" | "all";

export function publishSelectionOf(
  candidateIds: readonly string[],
  checked: readonly string[],
): PublishSelection {
  const count = candidateIds.filter((id) => checked.includes(id)).length;
  if (count === 0) return "none";
  return count === candidateIds.length ? "all" : "some";
}

export function toggleAllPublishCandidates(
  candidateIds: readonly string[],
  checked: readonly string[],
): readonly string[] {
  return publishSelectionOf(candidateIds, checked) === "all" ? [] : [...candidateIds];
}

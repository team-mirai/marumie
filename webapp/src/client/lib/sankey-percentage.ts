const UNDER_ONE_PERCENT = "1%未満";

export function formatSankeyPercentage(nodeValue?: number, totalValue?: number): string {
  if (!nodeValue || !totalValue || totalValue === 0) {
    return "";
  }

  const percentage = (nodeValue / totalValue) * 100;
  return percentage < 1 ? UNDER_ONE_PERCENT : `${Math.round(percentage)}%`;
}

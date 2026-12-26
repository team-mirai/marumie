interface ResearchFundCoverageInput {
  months: readonly string[];
  publishedThrough: string | null;
}

export function buildCoverageLabel(politicians: readonly ResearchFundCoverageInput[]): string {
  const range = buildCoverageRange(politicians);
  return range ? `${range}分を公開中` : "未公開";
}

export function buildGrantPeriodLabel(coverage: ResearchFundCoverageInput): string | null {
  const range = buildCoverageRange([coverage]);
  return range ? `${range}分` : null;
}

function buildCoverageRange(politicians: readonly ResearchFundCoverageInput[]): string | null {
  const months = politicians.flatMap((politician) =>
    politician.publishedThrough
      ? [...politician.months, politician.publishedThrough]
      : [...politician.months],
  );
  if (months.length === 0) return null;

  const start = months.reduce((a, b) => (a < b ? a : b));
  const end = months.reduce((a, b) => (a > b ? a : b));
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  if (start === end) return monthLabel(start);
  return sameYear
    ? `${Number(start.slice(0, 4))}年${monthNumber(start)}-${monthNumber(end)}月`
    : `${monthLabel(start)}-${monthLabel(end)}`;
}

function monthLabel(month: string): string {
  return `${Number(month.slice(0, 4))}年${monthNumber(month)}月`;
}

function monthNumber(month: string): number {
  return Number(month.split("-")[1]);
}

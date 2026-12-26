interface ResearchFundPoliticianYearList<T> {
  financialYear: number;
  politicians: readonly T[];
}

interface ResearchFundPoliticianAcrossYears<T> {
  slug: string;
  latest: T;
  publishedYears: { financialYear: number; politician: T }[];
}

export function mergeResearchFundPoliticiansAcrossYears<T extends { slug: string }>(
  listsByYear: readonly ResearchFundPoliticianYearList<T>[],
  isPublished: (politician: T) => boolean = () => true,
): ResearchFundPoliticianAcrossYears<T>[] {
  const newestFirst = [...listsByYear].sort((a, b) => b.financialYear - a.financialYear);
  const merged = new Map<string, ResearchFundPoliticianAcrossYears<T>>();
  for (const { financialYear, politicians } of newestFirst) {
    for (const politician of politicians) {
      let entry = merged.get(politician.slug);
      if (!entry) {
        entry = { slug: politician.slug, latest: politician, publishedYears: [] };
        merged.set(politician.slug, entry);
      }
      if (isPublished(politician)) entry.publishedYears.push({ financialYear, politician });
    }
  }
  return [...merged.values()];
}

export function chooseResearchFundPageYear(
  publishedYears: readonly number[],
  currentYear: number | null,
): number | null {
  if (currentYear !== null && publishedYears.includes(currentYear)) return currentYear;
  return publishedYears.length > 0 ? Math.max(...publishedYears) : null;
}

export const PUBLIC_RESEARCH_FUND_POLITICIAN_CONDITION = { isResearchFundPublic: true } as const;

export const PUBLISHED_JOURNAL_ENTRY_CONDITION = { status: "published" } as const;

export const COMING_SOON_POLITICIAN_CONDITION = {
  researchFundComingSoonNote: { not: null },
} as const;

export const ResearchFundPublication = {
  isPublishedYear(publishedEntries: readonly unknown[]): boolean {
    return publishedEntries.length > 0;
  },

  isComingSoon(comingSoonNote: string | null): boolean {
    return comingSoonNote !== null;
  },

  excludePublished<T extends { slug: string }>(
    comingSoon: readonly T[],
    published: readonly { slug: string }[],
  ): T[] {
    const publishedSlugs = new Set(published.map((politician) => politician.slug));
    return comingSoon.filter((politician) => !publishedSlugs.has(politician.slug));
  },
};

import {
  chooseResearchFundPageYear,
  mergeResearchFundPoliticiansAcrossYears,
} from "@/server/contexts/research-fund/domain/models/research-fund-politicians-across-years";

export interface PoliticianNavMember {
  slug: string;
  name: string;
}

export interface PoliticianNav<T extends PoliticianNavMember> {
  prev: T;
  next: T;
  members: (T & { current: boolean })[];
  others: T[];
}

export function buildPoliticianNav<T extends PoliticianNavMember>(
  members: T[],
  currentSlug: string,
): PoliticianNav<T> | null {
  if (members.length <= 1) return null;
  const index = members.findIndex((member) => member.slug === currentSlug);
  const prevIndex =
    index === -1 ? members.length - 1 : (index - 1 + members.length) % members.length;
  const nextIndex = index === -1 ? 0 : (index + 1) % members.length;
  return {
    prev: members[prevIndex],
    next: members[nextIndex],
    members: members.map((member, i) => ({ ...member, current: i === index })),
    others: members.filter((member) => member.slug !== currentSlug),
  };
}

export function mergeNavMembersAcrossYears<T extends PoliticianNavMember & { comingSoon: boolean }>(
  currentYear: number,
  listsByYear: { financialYear: number; members: T[] }[],
): (T & { financialYear: number })[] {
  return mergeResearchFundPoliticiansAcrossYears(
    listsByYear.map(({ financialYear, members }) => ({ financialYear, politicians: members })),
    (member) => !member.comingSoon,
  ).map(({ latest, publishedYears }) => {
    const year = chooseResearchFundPageYear(
      publishedYears.map((entry) => entry.financialYear),
      currentYear,
    );
    const chosen = publishedYears.find((entry) => entry.financialYear === year);
    return chosen
      ? { ...chosen.politician, financialYear: chosen.financialYear }
      : { ...latest, financialYear: currentYear };
  });
}

export function politicianPageHref(pathSlug: string, financialYear: number): string {
  return `/p/${encodeURIComponent(pathSlug)}/${financialYear}`;
}

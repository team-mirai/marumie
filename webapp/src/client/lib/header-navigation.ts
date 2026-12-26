import { politicianPhotoUrl } from "@/client/lib/politician-photo-url";
import { parsePoliticianPathSegment } from "@/shared/research-fund/preview-path";
import { PublishedFiscalYears } from "@/server/contexts/public-finance/domain/models/published-fiscal-years";
import { ResearchFundPublication } from "@/server/contexts/research-fund/domain/models/research-fund-publication";
import {
  chooseResearchFundPageYear,
  mergeResearchFundPoliticiansAcrossYears,
} from "@/server/contexts/research-fund/domain/models/research-fund-politicians-across-years";

export const FAQ_URL = "https://team-mirai.notion.site/FAQ-27ef6f56bae180c085e9f97d05a5d59c";
export const SOURCE_CODE_URL = "https://github.com/team-mirai/marumie";
export const RESEARCH_FUND_FEEDBACK_URL = "https://forms.gle/MSYSfpJRU9AR1B7s9";
export const ABOUT_HREF = "/about";
export const DATA_NOTES_HREF = "/#explanation";

type HeaderNavKey = "pf" | "rf" | "about" | "faq" | "data";

interface HeaderNavItem {
  key: HeaderNavKey;
  label: string;
}

const HEADER_NAV_ITEMS: readonly HeaderNavItem[] = [
  { key: "pf", label: "政党・政治団体" },
  { key: "rf", label: "調研費" },
  { key: "about", label: "まる見え政治資金とは" },
  { key: "faq", label: "よくあるご質問" },
  { key: "data", label: "データについて" },
];

export function getHeaderNavItems(hasResearchFundPoliticians: boolean): readonly HeaderNavItem[] {
  return hasResearchFundPoliticians
    ? HEADER_NAV_ITEMS
    : HEADER_NAV_ITEMS.filter((item) => item.key !== "rf");
}

export function isMenuNavKey(key: HeaderNavKey): key is "pf" | "rf" {
  return key === "pf" || key === "rf";
}

type HeaderCurrentPage =
  | { kind: "organization"; slug: string; year: number | null }
  | { kind: "politician"; slug: string; year: number | null }
  | { kind: "about" }
  | { kind: "other" };

export function parseHeaderPath(pathname: string): HeaderCurrentPage {
  const [, root, slugSegment, yearSegment] = pathname.split("/");
  if (root === "about") return { kind: "about" };
  if ((root === "o" || root === "p") && slugSegment) {
    const parsedYear = yearSegment ? Number.parseInt(yearSegment, 10) : Number.NaN;
    const year = Number.isNaN(parsedYear) ? null : parsedYear;
    const slug = decodeURIComponent(slugSegment);
    if (root === "o") return { kind: "organization", slug, year };
    return { kind: "politician", slug: parsePoliticianPathSegment(slug).slug, year };
  }
  return { kind: "other" };
}

export function getCurrentNavKey(current: HeaderCurrentPage): HeaderNavKey | null {
  switch (current.kind) {
    case "organization":
      return "pf";
    case "politician":
      return "rf";
    case "about":
      return "about";
    default:
      return null;
  }
}

function organizationYearHref(slug: string, year: number): string {
  return `/o/${encodeURIComponent(slug)}/${year}`;
}

function politicianYearHref(slug: string, year: number): string {
  return `/p/${encodeURIComponent(slug)}/${year}`;
}

export interface HeaderOrganizationMenuItem {
  slug: string;
  name: string;
  officialName: string | null;
  kind: "party" | "group";
  hasPhoto: boolean;
  isCurrent: boolean;
  href: string;
  years: { year: number; href: string; isSelected: boolean }[];
}

export function buildOrganizationMenuItems(
  organizations: readonly {
    slug: string;
    displayName: string;
    orgName: string | null;
    kind: "party" | "group";
    hasPhoto: boolean;
  }[],
  current: HeaderCurrentPage,
): HeaderOrganizationMenuItem[] {
  return organizations.map((organization) => {
    const isCurrent = current.kind === "organization" && current.slug === organization.slug;
    const selectedYear = isCurrent ? current.year : null;
    return {
      slug: organization.slug,
      name: organization.displayName,
      officialName: organization.orgName,
      kind: organization.kind,
      hasPhoto: organization.hasPhoto,
      isCurrent,
      href: organizationYearHref(
        organization.slug,
        selectedYear ?? PublishedFiscalYears.defaultYear,
      ),
      years: PublishedFiscalYears.all.map((year) => ({
        year,
        href: organizationYearHref(organization.slug, year),
        isSelected: selectedYear === year,
      })),
    };
  });
}

export interface HeaderPoliticianMenuItem {
  slug: string;
  name: string;
  photoUrl: string | null;
  isCurrent: boolean;
  href: string;
  years: { year: number; href: string; isSelected: boolean }[];
}

export function buildPoliticianMenuItems(
  politiciansByYear: Readonly<
    Record<number, readonly { slug: string; name: string; hasPhoto: boolean }[]>
  >,
  current: HeaderCurrentPage,
): HeaderPoliticianMenuItem[] {
  const merged = mergeResearchFundPoliticiansAcrossYears(
    PublishedFiscalYears.all.map((financialYear) => ({
      financialYear,
      politicians: politiciansByYear[financialYear] ?? [],
    })),
  );

  return merged.map(({ slug, latest: { name, hasPhoto }, publishedYears }) => {
    const years = publishedYears.map((entry) => entry.financialYear);
    const isCurrent = current.kind === "politician" && current.slug === slug;
    const pageYear = chooseResearchFundPageYear(years, isCurrent ? current.year : null) ?? years[0];
    const selectedYear = isCurrent && pageYear === current.year ? pageYear : null;
    return {
      slug,
      name,
      photoUrl: hasPhoto ? politicianPhotoUrl(slug) : null,
      isCurrent,
      href: politicianYearHref(slug, pageYear),
      years: [...years]
        .sort((a, b) => a - b)
        .map((year) => ({
          year,
          href: politicianYearHref(slug, year),
          isSelected: selectedYear === year,
        })),
    };
  });
}

export interface ComingSoonPoliticianMenuItem {
  slug: string;
  name: string;
  photoUrl: string | null;
  isCurrent: boolean;
  href: string;
}

export function buildComingSoonPoliticianMenuItems(
  comingSoon: readonly { slug: string; name: string; hasPhoto: boolean }[],
  published: readonly { slug: string }[],
  current: HeaderCurrentPage = { kind: "other" },
): ComingSoonPoliticianMenuItem[] {
  const latestYear = Math.max(...PublishedFiscalYears.all);
  return ResearchFundPublication.excludePublished(comingSoon, published).map((politician) => ({
    slug: politician.slug,
    name: politician.name,
    photoUrl: politician.hasPhoto ? politicianPhotoUrl(politician.slug) : null,
    isCurrent: current.kind === "politician" && current.slug === politician.slug,
    href: politicianYearHref(politician.slug, latestYear),
  }));
}

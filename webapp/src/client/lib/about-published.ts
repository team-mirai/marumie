import { sortFooterPoliticiansByKana } from "@/client/lib/footer-navigation";
import { buildPoliticianMenuItems } from "@/client/lib/header-navigation";

export interface AboutPublishedCategory<T> {
  label: string;
  items: T[];
}

export interface AboutPublishedParty {
  slug: string;
  name: string;
}

export interface AboutPublishedPolitician {
  slug: string;
  name: string;
  photoUrl: string | null;
}

export interface AboutPublishedGroup {
  slug: string;
  label: string;
  hasPhoto: boolean;
}

export interface AboutPublishedSummary {
  total: number;
  parties: AboutPublishedCategory<AboutPublishedParty>;
  politicians: AboutPublishedCategory<AboutPublishedPolitician>;
  groups: AboutPublishedCategory<AboutPublishedGroup>;
}

interface OrganizationSource {
  slug: string;
  displayName: string;
  orgName: string | null;
  hasPhoto: boolean;
}

interface PoliticianSource {
  slug: string;
  name: string;
  nameKana: string | null;
  hasPhoto: boolean;
}

export function buildAboutPublishedSummary(
  parties: readonly OrganizationSource[],
  groups: readonly OrganizationSource[],
  politiciansByYear: Readonly<Record<number, readonly PoliticianSource[]>>,
): AboutPublishedSummary {
  const politicians = sortFooterPoliticiansByKana(
    buildPoliticianMenuItems(politiciansByYear, { kind: "other" }),
    politiciansByYear,
  ).map(({ slug, name, photoUrl }) => ({ slug, name, photoUrl }));

  return {
    total: parties.length + politicians.length + groups.length,
    parties: {
      label: "政党",
      items: parties.map((party) => ({ slug: party.slug, name: party.displayName })),
    },
    politicians: { label: "議員の調研費", items: politicians },
    groups: {
      label: "議員の政治団体",
      items: groups.map((group) => ({
        slug: group.slug,
        label: group.orgName ? `${group.displayName}（${group.orgName}）` : group.displayName,
        hasPhoto: group.hasPhoto,
      })),
    },
  };
}

export function describeAboutPublishedSummary(summary: AboutPublishedSummary): string {
  const breakdown = [summary.parties, summary.politicians, summary.groups]
    .filter((category) => category.items.length > 0)
    .map((category) => `${category.label}${category.items.length}`)
    .join("、");
  return breakdown ? `${summary.total}（${breakdown}）` : String(summary.total);
}

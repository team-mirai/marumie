import "server-only";

import type { OrganizationKind } from "@/server/contexts/public-finance/domain/models/organization-kind";
import { POLITICIAN_PHOTO_MAX_BYTES } from "@/shared/models/politician-photo";
import type { FinancialSummary } from "@/types/financial-summary";
import type { SankeyData } from "@/types/sankey";
import { loadOrganizationPhotoUrl } from "@/server/contexts/public-finance/presentation/loaders/load-organization-photo-url";
import { loadOrganizations } from "@/server/contexts/public-finance/presentation/loaders/load-organizations";
import { loadTopPageData } from "@/server/contexts/public-finance/presentation/loaders/load-top-page-data";

interface OrganizationOgImageData {
  displayName: string;
  kind: OrganizationKind;
  friendly: SankeyData;
  summary: FinancialSummary;
  photo: Uint8Array | null;
}

export async function loadOrganizationOgImageData(
  slug: string,
  financialYear: number,
): Promise<OrganizationOgImageData | null> {
  const { organizations } = await loadOrganizations();
  const organization = organizations.find((org) => org.slug === slug);
  if (!organization) return null;

  const data = await loadTopPageData({ slugs: [slug], page: 1, perPage: 6, financialYear });
  if (!data?.friendly) return null;

  const photo =
    organization.kind === "group" && organization.hasPhoto
      ? await fetchPhoto(slug).catch(() => null)
      : null;
  return {
    displayName: organization.displayName,
    kind: organization.kind,
    friendly: data.friendly,
    summary: data.summary,
    photo,
  };
}

const PHOTO_FETCH_TIMEOUT_MS = 3000;

async function fetchPhoto(slug: string): Promise<Uint8Array | null> {
  const url = await loadOrganizationPhotoUrl(slug);
  if (!url) return null;
  const response = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(PHOTO_FETCH_TIMEOUT_MS),
  });
  if (!response.ok) return null;
  if (Number(response.headers.get("content-length") ?? 0) > POLITICIAN_PHOTO_MAX_BYTES) return null;
  const bytes = new Uint8Array(await response.arrayBuffer());
  return bytes.byteLength <= POLITICIAN_PHOTO_MAX_BYTES ? bytes : null;
}

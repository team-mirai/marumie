import "server-only";

import { POLITICIAN_PHOTO_MAX_BYTES } from "@/shared/models/politician-photo";
import type { SankeyData } from "@/types/sankey";
import { loadPoliticianPhotoUrl } from "@/server/contexts/research-fund/presentation/loaders/load-politician-photo-url";
import { loadResearchFundPageByPath } from "@/server/contexts/research-fund/presentation/loaders/load-research-fund-page-by-path";

interface ResearchFundOgImageData {
  slug: string;
  name: string;
  sankey: SankeyData;
  totals: { in: number; out: number };
  photo: Uint8Array | null;
}

export async function loadResearchFundOgImageData(
  pathSlug: string,
  financialYear: number,
): Promise<ResearchFundOgImageData | null> {
  const page = await loadResearchFundPageByPath({ pathSlug, financialYear });
  if (!page) return null;
  const { data } = page;

  const photo = data.politician.hasPhoto ? await fetchPhoto(pathSlug).catch(() => null) : null;
  return {
    slug: data.politician.slug,
    name: data.politician.name,
    sankey: data.sankey.detailed,
    totals: { in: data.kpi.granted, out: data.kpi.spent },
    photo,
  };
}

const PHOTO_FETCH_TIMEOUT_MS = 3000;

async function fetchPhoto(pathSlug: string): Promise<Uint8Array | null> {
  const url = await loadPoliticianPhotoUrl(pathSlug);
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

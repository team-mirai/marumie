import "server-only";

import type { ResearchFundPageData } from "@/server/contexts/research-fund/domain/models/research-fund-page";
import { canViewResearchFundPage } from "@/server/contexts/research-fund/domain/services/research-fund-page-access";
import { loadResearchFundPage } from "@/server/contexts/research-fund/presentation/loaders/load-research-fund-page";
import { parsePoliticianPathSegment } from "@/shared/research-fund/preview-path";
import { readResearchFundPreviewSecret } from "@/shared/research-fund/preview-token";

interface ResearchFundPageByPath {
  data: ResearchFundPageData;
  pathSlug: string;
  isPreview: boolean;
}

export async function loadResearchFundPageByPath({
  pathSlug,
  financialYear,
}: {
  pathSlug: string;
  financialYear: number;
}): Promise<ResearchFundPageByPath | null> {
  const { slug, previewToken } = parsePoliticianPathSegment(pathSlug);
  const data = await loadResearchFundPage({ slug, financialYear });
  if (!data) return null;

  const canView = canViewResearchFundPage({
    slug,
    isPublic: data.isPublic,
    previewToken,
    previewSecret: readResearchFundPreviewSecret(),
  });
  if (!canView) return null;

  return { data, pathSlug, isPreview: previewToken !== null };
}

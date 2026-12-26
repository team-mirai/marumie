import { buildPoliticianPathSegment } from "@/shared/research-fund/preview-path";
import { deriveResearchFundPreviewToken } from "@/shared/research-fund/preview-token";

export type ResearchFundPageUrl =
  { kind: "public"; url: string } | { kind: "preview"; url: string } | { kind: "unavailable" };

interface ResearchFundPageUrlInput {
  webappUrl: string;
  previewSecret: string | null;
  slug: string;
  isResearchFundPublic: boolean;
}

export function buildResearchFundPageUrl({
  webappUrl,
  previewSecret,
  slug,
  isResearchFundPublic,
}: ResearchFundPageUrlInput): ResearchFundPageUrl {
  const origin = webappUrl.replace(/\/+$/, "");
  if (isResearchFundPublic) {
    return { kind: "public", url: `${origin}/p/${encodeURIComponent(slug)}` };
  }
  if (!previewSecret) return { kind: "unavailable" };
  const segment = buildPoliticianPathSegment(
    slug,
    deriveResearchFundPreviewToken(previewSecret, slug),
  );
  return { kind: "preview", url: `${origin}/p/${encodeURIComponent(segment)}` };
}

import { verifyResearchFundPreviewToken } from "@/shared/research-fund/preview-token";

interface ResearchFundPageAccessInput {
  slug: string;
  isPublic: boolean;
  previewToken: string | null;
  previewSecret: string | null;
}

export function canViewResearchFundPage({
  slug,
  isPublic,
  previewToken,
  previewSecret,
}: ResearchFundPageAccessInput): boolean {
  if (previewToken === null) return isPublic;
  return verifyResearchFundPreviewToken(previewSecret, slug, previewToken);
}

export function canServePoliticianPhoto(
  input: ResearchFundPageAccessInput & {
    isComingSoon: boolean;
  },
): boolean {
  return input.isComingSoon || canViewResearchFundPage(input);
}

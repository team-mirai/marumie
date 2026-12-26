import { MAX_SNS_URLS, isHttpUrl } from "@/shared/models/profile-links";

export interface PoliticalOrganization {
  id: string;
  displayName: string;
  orgName: string | null;
  slug: string;
  description: string | null;
  websiteUrl: string | null;
  snsUrls: string[];
  photoPath: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PoliticalOrganizationLinks {
  websiteUrl: string;
  snsUrls: string[];
}

export const PoliticalOrganizationLinks = {
  normalize(input: PoliticalOrganizationLinks): PoliticalOrganizationLinks {
    return {
      websiteUrl: input.websiteUrl.trim(),
      snsUrls: input.snsUrls.map((url) => url.trim()).filter((url) => url !== ""),
    };
  },
  validate(input: PoliticalOrganizationLinks): string | null {
    if (input.websiteUrl && !isHttpUrl(input.websiteUrl))
      return "公式サイトの URL を正しく入力してください";
    if (input.snsUrls.length > MAX_SNS_URLS) return `SNS の URL は${MAX_SNS_URLS}件までです`;
    const invalidSns = input.snsUrls.findIndex((url) => !isHttpUrl(url));
    if (invalidSns >= 0) return `SNS の URL（${invalidSns + 1}件目）を正しく入力してください`;
    return null;
  },
};

export interface PoliticalOrganizationInput {
  displayName: string;
  slug: string;
  orgName?: string;
  description?: string;
  websiteUrl?: string;
  snsUrls?: string[];
}

export interface NormalizedPoliticalOrganizationInput {
  displayName: string;
  slug: string;
  orgName: string | null;
  description: string | null;
  websiteUrl?: string | null;
  snsUrls?: string[];
}

export const PoliticalOrganizationInput = {
  normalize(input: PoliticalOrganizationInput): NormalizedPoliticalOrganizationInput {
    const links = PoliticalOrganizationLinks.normalize({
      websiteUrl: input.websiteUrl ?? "",
      snsUrls: input.snsUrls ?? [],
    });
    return {
      displayName: input.displayName.trim(),
      slug: input.slug.trim(),
      orgName: input.orgName?.trim() || null,
      description: input.description?.trim() || null,
      ...(input.websiteUrl !== undefined && { websiteUrl: links.websiteUrl || null }),
      ...(input.snsUrls !== undefined && { snsUrls: links.snsUrls }),
    };
  },
  validateRequired(input: Pick<PoliticalOrganizationInput, "displayName" | "slug">): string | null {
    if (!input.displayName.trim()) return "表示名は必須です";
    if (!input.slug.trim()) return "スラッグは必須です";
    return null;
  },
  validate(input: NormalizedPoliticalOrganizationInput): string | null {
    return (
      PoliticalOrganizationInput.validateRequired(input) ??
      PoliticalOrganizationLinks.validate({
        websiteUrl: input.websiteUrl ?? "",
        snsUrls: input.snsUrls ?? [],
      })
    );
  },
};

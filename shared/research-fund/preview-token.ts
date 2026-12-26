import { createHmac, timingSafeEqual } from "node:crypto";

const PREVIEW_TOKEN_PURPOSE = "research-fund-preview";

const PREVIEW_TOKEN_HEX_LENGTH = 32;

export function readResearchFundPreviewSecret(
  env: Record<string, string | undefined> = process.env,
): string | null {
  return env.RESEARCH_FUND_PREVIEW_SECRET || null;
}

export function deriveResearchFundPreviewToken(secret: string, slug: string): string {
  return createHmac("sha256", secret)
    .update(`${PREVIEW_TOKEN_PURPOSE}:${slug}`)
    .digest("hex")
    .slice(0, PREVIEW_TOKEN_HEX_LENGTH);
}

export function verifyResearchFundPreviewToken(
  secret: string | null,
  slug: string,
  previewToken: string,
): boolean {
  if (!secret) return false;
  const expected = Buffer.from(deriveResearchFundPreviewToken(secret, slug));
  const actual = Buffer.from(previewToken);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

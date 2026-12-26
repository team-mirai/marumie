// why: ISR はパスごとにキャッシュするので、プレビュー用の文字列をクエリ文字列に入れると 404 と表示が混ざる
const PREVIEW_SEPARATOR = "~";

const PREVIEW_TOKEN_PATTERN = /^[0-9a-f]{32}$/;

export interface PoliticianPathSegment {
  slug: string;
  previewToken: string | null;
}

export function parsePoliticianPathSegment(segment: string): PoliticianPathSegment {
  const separatorIndex = segment.lastIndexOf(PREVIEW_SEPARATOR);
  if (separatorIndex > 0) {
    const previewToken = segment.slice(separatorIndex + 1);
    if (PREVIEW_TOKEN_PATTERN.test(previewToken)) {
      return { slug: segment.slice(0, separatorIndex), previewToken };
    }
  }
  return { slug: segment, previewToken: null };
}

export function buildPoliticianPathSegment(slug: string, previewToken: string | null): string {
  return previewToken ? `${slug}${PREVIEW_SEPARATOR}${previewToken}` : slug;
}

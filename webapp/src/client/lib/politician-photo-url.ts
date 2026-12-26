export function politicianPhotoUrl(pathSlug: string): string {
  return `/api/research-fund/politicians/${encodeURIComponent(pathSlug)}/photo`;
}

export function researchFundDocumentUrl(
  target: { politicianId: string; bookId: string },
  documentId: string,
  version: "original" | "masked" = "original",
): string {
  const params = new URLSearchParams({ bookId: target.bookId, politicianId: target.politicianId });
  if (version === "masked") params.set("version", "masked");
  return `/api/research-fund/documents/${encodeURIComponent(documentId)}?${params.toString()}`;
}

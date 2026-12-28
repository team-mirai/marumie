export type ResearchFundDocumentVersion = "original" | "masked";

export function researchFundDocumentPageUrl(
  target: { politicianId: string; bookId: string },
  documentId: string,
  {
    version,
    imageVersion,
    page,
  }: { version: ResearchFundDocumentVersion; imageVersion: string; page: number },
): string {
  const params = new URLSearchParams({
    bookId: target.bookId,
    politicianId: target.politicianId,
    version,
    image: imageVersion,
  });
  return `/api/research-fund/documents/${encodeURIComponent(documentId)}/pages/${page}?${params.toString()}`;
}

export function researchFundDocumentUrl(
  target: { politicianId: string; bookId: string },
  documentId: string,
  version: ResearchFundDocumentVersion = "original",
): string {
  const params = new URLSearchParams({ bookId: target.bookId, politicianId: target.politicianId });
  if (version === "masked") params.set("version", "masked");
  return `/api/research-fund/documents/${encodeURIComponent(documentId)}?${params.toString()}`;
}

export type ResearchFundReceiptKind = "image" | "pdf";

export function receiptKindOf(mime: string | null): ResearchFundReceiptKind | null {
  if (!mime) return null;
  const type = mime.split(";")[0].trim().toLowerCase();
  if (type === "application/pdf") return "pdf";
  if (type.startsWith("image/")) return "image";
  return null;
}

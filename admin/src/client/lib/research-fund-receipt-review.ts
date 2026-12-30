import type { DocumentPageRequest } from "@/client/lib/research-fund-document-page-cache";
import { researchFundDocumentPageUrl } from "@/client/lib/research-fund-document-url";
import type { ReceiptLink } from "@/client/lib/research-fund-receipt-link";
import type { DocumentMasking } from "@/server/contexts/research-fund/domain/models/document-masking";
import type { ReviewEntry } from "@/server/contexts/research-fund/domain/models/journal-review";
import { MaskingReview } from "@/server/contexts/research-fund/domain/models/masking-review";

type Maskings = Readonly<Record<string, DocumentMasking>>;

const PRELOADED_RECEIPTS = 2;

export interface ReceiptReviewSession {
  documentIds: readonly string[];
  index: number;
  entryId: string;
  initialPage?: number;
}

export interface ReceiptPagePlan extends DocumentPageRequest {
  original: string | null;
  masked: string | null;
}

interface ReceiptReviewSummary {
  confirmed: number;
  unconfirmed: number;
  revising: number;
  unavailable: number;
}

export function startReceiptReview(
  visible: readonly ReviewEntry[],
  entry: Pick<ReviewEntry, "id" | "documentId">,
): ReceiptReviewSession | null {
  if (entry.documentId === null) return null;
  const listed = [
    ...new Set(visible.flatMap((e) => (e.documentId === null ? [] : [e.documentId]))),
  ];
  const documentIds = listed.includes(entry.documentId) ? listed : [entry.documentId, ...listed];
  return { documentIds, index: documentIds.indexOf(entry.documentId), entryId: entry.id };
}

export function openReceiptLink(
  { documentId, page }: ReceiptLink,
  visible: readonly ReviewEntry[],
  entries: readonly ReviewEntry[],
): ReceiptReviewSession | null {
  const entry = [...visible, ...entries].find((e) => e.documentId === documentId);
  const session = entry === undefined ? null : startReceiptReview(visible, entry);
  return session && { ...session, initialPage: page };
}

export function summarizeReceiptReview(
  documentIds: readonly string[],
  maskings: Maskings,
): ReceiptReviewSummary {
  const summary: ReceiptReviewSummary = {
    confirmed: 0,
    unconfirmed: 0,
    revising: 0,
    unavailable: 0,
  };
  for (const id of documentIds) {
    const state = MaskingReview.stateOf(maskings[id]);
    summary[MaskingReview.isReviewable(state) || state === "revising" ? state : "unavailable"] += 1;
  }
  return summary;
}

export function isCreatingAnyReceipt(documentIds: readonly string[], maskings: Maskings): boolean {
  return documentIds.some((id) => {
    const masking = maskings[id];
    if (masking === undefined) return false;
    const state = MaskingReview.stateOf(masking);
    return state === "pending" || state === "running";
  });
}

export function nextUnconfirmedIndex(
  { documentIds, index }: ReceiptReviewSession,
  maskings: Maskings,
): number | null {
  for (let step = 1; step <= documentIds.length; step += 1) {
    const candidate = (index + step) % documentIds.length;
    if (MaskingReview.stateOf(maskings[documentIds[candidate]]) === "unconfirmed") return candidate;
  }
  return null;
}

export function planReceiptPages(
  { documentIds, index }: Pick<ReceiptReviewSession, "documentIds" | "index">,
  maskings: Maskings,
  target: { politicianId: string; bookId: string },
  { page, pageCount }: { page: number; pageCount: number },
): ReceiptPagePlan {
  const pageOf = (documentId: string, number: number) =>
    receiptPageUrls(target, documentId, maskings[documentId], number);
  const listed = (ids: readonly string[]) => ids.flatMap((id) => urlsOf(pageOf(id, 1)));
  const current = documentIds[index];
  const shown = pageOf(current, page);
  return {
    ...shown,
    visible: urlsOf(shown),
    upcoming: [
      ...(page < pageCount ? urlsOf(pageOf(current, page + 1)) : []),
      ...listed(documentIds.slice(index + 1, index + 1 + PRELOADED_RECEIPTS)),
    ],
    kept: listed(documentIds.slice(Math.max(0, index - 1), index + 1)),
  };
}

function receiptPageUrls(
  target: { politicianId: string; bookId: string },
  documentId: string,
  masking: DocumentMasking | undefined,
  page: number,
): Pick<ReceiptPagePlan, "original" | "masked"> {
  if (masking === undefined) return { original: null, masked: null };
  const { imageVersion } = masking;
  const state = MaskingReview.stateOf(masking);
  const comparable = MaskingReview.isReviewable(state) || state === "revising";
  const url = (version: "original" | "masked") =>
    researchFundDocumentPageUrl(target, documentId, { version, imageVersion, page });
  return { original: url("original"), masked: comparable ? url("masked") : null };
}

function urlsOf({ original, masked }: Pick<ReceiptPagePlan, "original" | "masked">): string[] {
  return [original, masked].filter((url) => url !== null);
}

export function lastReviewedEntryId(
  { documentIds, index, entryId }: ReceiptReviewSession,
  visible: readonly ReviewEntry[],
): string | null {
  const rows = visible.filter((e) => e.documentId === documentIds[index]);
  return (rows.find((e) => e.id === entryId) ?? rows[0])?.id ?? null;
}

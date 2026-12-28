import type { DocumentMasking } from "@/server/contexts/research-fund/domain/models/document-masking";
import type { ReviewEntry } from "@/server/contexts/research-fund/domain/models/journal-review";
import { MaskingReview } from "@/server/contexts/research-fund/domain/models/masking-review";

type Maskings = Readonly<Record<string, DocumentMasking>>;

export interface ReceiptReviewSession {
  documentIds: readonly string[];
  index: number;
  entryId: string;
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

export function lastReviewedEntryId(
  { documentIds, index, entryId }: ReceiptReviewSession,
  visible: readonly ReviewEntry[],
): string | null {
  const rows = visible.filter((e) => e.documentId === documentIds[index]);
  return (rows.find((e) => e.id === entryId) ?? rows[0])?.id ?? null;
}

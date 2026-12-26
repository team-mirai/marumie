export const RECEIPT_NUMBERED_ENTRY_CONDITION = {
  status: "published",
  receiptAbsent: false,
} as const;

interface ReceiptNumberingEntry {
  readonly status: string;
  readonly receiptAbsent: boolean;
  readonly documentId: string | null;
}

export function isReceiptNumberedEntry<T extends ReceiptNumberingEntry>(
  entry: T,
): entry is T & { readonly documentId: string } {
  return (
    entry.documentId !== null &&
    entry.status === RECEIPT_NUMBERED_ENTRY_CONDITION.status &&
    entry.receiptAbsent === RECEIPT_NUMBERED_ENTRY_CONDITION.receiptAbsent
  );
}

export function awaitsReceiptNumber<
  T extends ReceiptNumberingEntry & { readonly receiptNumber: number | null },
>(entry: T): entry is T & { readonly documentId: string; readonly receiptNumber: null } {
  return isReceiptNumberedEntry(entry) && entry.receiptNumber === null;
}

export interface ReceiptNumberingDocument {
  readonly id: string;
  readonly receiptNumber: number | null;
  readonly firstPublishedEntryDate: string | null;
}

export interface ReceiptNumberAssignment {
  readonly documentId: string;
  readonly receiptNumber: number;
}

function compareIds(a: string, b: string) {
  const left = BigInt(a);
  const right = BigInt(b);
  return left < right ? -1 : left > right ? 1 : 0;
}

export function planReceiptNumbers(
  documents: readonly ReceiptNumberingDocument[],
): ReceiptNumberAssignment[] {
  const max = documents.reduce((value, d) => Math.max(value, d.receiptNumber ?? 0), 0);
  return documents
    .filter(
      (d): d is ReceiptNumberingDocument & { firstPublishedEntryDate: string } =>
        d.receiptNumber === null && d.firstPublishedEntryDate !== null,
    )
    .sort(
      (a, b) =>
        a.firstPublishedEntryDate.localeCompare(b.firstPublishedEntryDate) ||
        compareIds(a.id, b.id),
    )
    .map((d, i) => ({ documentId: d.id, receiptNumber: max + i + 1 }));
}

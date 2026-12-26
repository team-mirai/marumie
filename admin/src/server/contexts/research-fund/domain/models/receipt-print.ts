import { isReceiptNumberedEntry } from "@/server/contexts/research-fund/domain/models/receipt-number";
import {
  compareSubmissionOrder,
  legalCategoryNumber,
  type SubmissionLedgerBook,
  type SubmissionLedgerEntry,
} from "@/server/contexts/research-fund/domain/models/submission-ledger";

// why: 議員課への通常の提出では 1 万円を超える領収書だけを出す（全件を出すのは少額開示請求のとき）
const RECEIPT_PRINT_THRESHOLD = 10000;

export const RECEIPT_PRINT_SCOPES = ["over-threshold", "all"] as const;
export type ReceiptPrintScope = (typeof RECEIPT_PRINT_SCOPES)[number];

export function isReceiptPrintScope(value: string): value is ReceiptPrintScope {
  return (RECEIPT_PRINT_SCOPES as readonly string[]).includes(value);
}

interface ReceiptPrintDocument {
  readonly documentId: string;
  readonly receiptNumber: number | null;
  readonly mime: string | null;
  readonly legalCategory: number | null;
  readonly firstDate: string;
  readonly totalAmount: number;
}

function minNullable(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return Math.min(a, b);
}

export function groupReceiptPrintDocuments(
  entries: readonly SubmissionLedgerEntry[],
): ReceiptPrintDocument[] {
  const documents = new Map<string, ReceiptPrintDocument>();
  for (const entry of entries) {
    if (!isReceiptNumberedEntry(entry)) continue;
    const category = legalCategoryNumber(entry.legalLabel);
    const current = documents.get(entry.documentId);
    documents.set(
      entry.documentId,
      current
        ? {
            ...current,
            legalCategory: minNullable(current.legalCategory, category),
            firstDate: entry.entryDate < current.firstDate ? entry.entryDate : current.firstDate,
            totalAmount: current.totalAmount + entry.amount,
          }
        : {
            documentId: entry.documentId,
            receiptNumber: entry.receiptNumber,
            mime: entry.documentMime,
            legalCategory: category,
            firstDate: entry.entryDate,
            totalAmount: entry.amount,
          },
    );
  }
  return [...documents.values()];
}

function inScope(document: ReceiptPrintDocument, scope: ReceiptPrintScope): boolean {
  return scope === "all" || document.totalAmount > RECEIPT_PRINT_THRESHOLD;
}

function compareDocuments(a: ReceiptPrintDocument, b: ReceiptPrintDocument): number {
  return compareSubmissionOrder(
    { legalCategory: a.legalCategory, date: a.firstDate, receiptNumber: a.receiptNumber },
    { legalCategory: b.legalCategory, date: b.firstDate, receiptNumber: b.receiptNumber },
  );
}

interface ReceiptPrintSelection {
  readonly documents: readonly (ReceiptPrintDocument & { readonly receiptNumber: number })[];
  readonly unnumberedCount: number;
}

export function selectReceiptPrintDocuments(
  entries: readonly SubmissionLedgerEntry[],
  scope: ReceiptPrintScope,
): ReceiptPrintSelection {
  const inRange = groupReceiptPrintDocuments(entries).filter((d) => inScope(d, scope));
  const numbered = inRange.filter(
    (d): d is ReceiptPrintDocument & { receiptNumber: number } => d.receiptNumber !== null,
  );
  return {
    documents: numbered.sort(compareDocuments),
    unnumberedCount: inRange.length - numbered.length,
  };
}

export function receiptPrintFilename(book: SubmissionLedgerBook, scope: ReceiptPrintScope): string {
  const suffix = scope === "all" ? "all" : "over10000";
  return `research_fund_receipts_${book.politicianSlug}_${book.financialYear}_${suffix}.pdf`;
}

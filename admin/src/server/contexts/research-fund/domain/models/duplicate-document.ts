import { ExtractedReceipt } from "@/server/contexts/research-fund/domain/models/extracted-receipt";
import {
  invoiceRegistrationNumbersConflict,
  normalizeInvoiceRegistrationNumber,
  normalizePayeeName,
} from "@/server/contexts/research-fund/domain/models/payee";

export interface ScannedDocument {
  documentId: string;
  originalFilename: string;
  rawJson: unknown;
  payeeIds: readonly string[];
}

export interface DuplicateDocument {
  documentId: string;
  originalFilename: string;
  date: string;
  totalAmount: number;
}

export type DuplicateDocuments = Record<string, DuplicateDocument[]>;

interface Fingerprint extends DuplicateDocument {
  invoiceRegistrationNumber: string | null;
  payeeId: string | null;
  issuerName: string | null;
}

function fingerprintOf(document: ScannedDocument): Fingerprint | null {
  const receipt = ExtractedReceipt.normalize(document.rawJson);
  if (receipt.status === "invalid") return null;
  const { date, issuer, items } = receipt.value;
  return {
    documentId: document.documentId,
    originalFilename: document.originalFilename,
    date,
    totalAmount: items.reduce((sum, item) => sum + item.amount, 0),
    invoiceRegistrationNumber:
      normalizeInvoiceRegistrationNumber(issuer?.invoice_registration_number ?? "") ?? null,
    payeeId: document.payeeIds.length === 1 ? document.payeeIds[0] : null,
    issuerName: normalizePayeeName(issuer?.name ?? "") || null,
  };
}

function issuersConflict(a: Fingerprint, b: Fingerprint): boolean {
  if (a.invoiceRegistrationNumber !== null && b.invoiceRegistrationNumber !== null)
    return invoiceRegistrationNumbersConflict(
      a.invoiceRegistrationNumber,
      b.invoiceRegistrationNumber,
    );
  for (const key of ["payeeId", "issuerName"] as const) {
    if (a[key] !== null && b[key] !== null) return a[key] !== b[key];
  }
  return false;
}

export function findDuplicateDocuments(documents: readonly ScannedDocument[]): DuplicateDocuments {
  const groups = new Map<string, Fingerprint[]>();
  for (const document of documents) {
    const fingerprint = fingerprintOf(document);
    if (fingerprint === null) continue;
    const key = `${fingerprint.date}:${fingerprint.totalAmount}`;
    groups.set(key, [...(groups.get(key) ?? []), fingerprint]);
  }
  const duplicates: DuplicateDocuments = {};
  for (const group of groups.values()) {
    for (const document of group) {
      const others = group.filter(
        (other) => other.documentId !== document.documentId && !issuersConflict(document, other),
      );
      if (others.length > 0)
        duplicates[document.documentId] = others.map(
          ({ documentId, originalFilename, date, totalAmount }) => ({
            documentId,
            originalFilename,
            date,
            totalAmount,
          }),
        );
    }
  }
  return duplicates;
}

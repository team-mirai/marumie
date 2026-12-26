import type { ReceiptIssuer } from "@/server/contexts/research-fund/domain/models/extracted-receipt";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

export const PAYEE_NAME_MAX_LENGTH = 255;
export const PAYEE_ADDRESS_MAX_LENGTH = 255;
export const PAYEE_POSTAL_CODE_INPUT_MAX_LENGTH = 10;
export const PAYEE_INVOICE_NUMBER_INPUT_MAX_LENGTH = 20;

export type PayeeLinkSource = "manual" | "rule" | "ai";

export interface Payee {
  id: string;
  politicianId: string;
  name: string;
  postalCode: string | null;
  // why: PostgreSQL の一意制約は NULL どうしを重複とみなさないので、未入力は空文字で持つ
  address: string;
  invoiceRegistrationNumber: string | null;
}

export interface PayeeSummary extends Payee {
  usageCount: number;
}

export interface PayeeJournalEntry {
  id: string;
  entryDate: string;
  description: string;
  amount: number;
  status: "draft" | "approved" | "published";
}

export interface PayeeFormInput {
  name: string;
  postalCode: string;
  address: string;
  invoiceRegistrationNumber: string;
}

export type PayeeInput = Omit<Payee, "id" | "politicianId">;

export class PayeeError extends Error {}

const HYPHENS = /[-‐‑‒–—―−ー－]/g;

function toHalfWidth(value: string): string {
  return value.normalize("NFKC").replace(/\s/g, "");
}

export function normalizePostalCode(value: string): string | null | undefined {
  const digits = toHalfWidth(value).replace(/^〒/, "").replace(HYPHENS, "");
  if (digits.length === 0) return null;
  if (!/^\d{7}$/.test(digits)) return undefined;
  return `${digits.slice(0, 3)}-${digits.slice(3)}`;
}

export function normalizeInvoiceRegistrationNumber(value: string): string | null | undefined {
  const normalized = toHalfWidth(value).replace(HYPHENS, "").toUpperCase();
  if (normalized.length === 0) return null;
  if (!/^T\d{13}$/.test(normalized)) return undefined;
  return normalized;
}

export function invoiceRegistrationNumbersConflict(a: string | null, b: string | null): boolean {
  return a !== null && b !== null && a !== b;
}

const LEGAL_ENTITY_ABBREVIATIONS: Readonly<Record<string, string>> = {
  "(株)": "株式会社",
  "(有)": "有限会社",
  "(同)": "合同会社",
  "(名)": "合名会社",
  "(資)": "合資会社",
  "(一社)": "一般社団法人",
  "(一財)": "一般財団法人",
  "(公社)": "公益社団法人",
  "(公財)": "公益財団法人",
  "(医)": "医療法人",
  "(特非)": "特定非営利活動法人",
  "(独)": "独立行政法人",
};
const LEGAL_ENTITY_ABBREVIATION = new RegExp(
  Object.keys(LEGAL_ENTITY_ABBREVIATIONS)
    .map((abbreviation) => abbreviation.replace(/[()]/g, "\\$&"))
    .join("|"),
  "g",
);

export function normalizePayeeName(name: string): string {
  return name
    .normalize("NFKC")
    .replace(/\s/g, "")
    .replace(LEGAL_ENTITY_ABBREVIATION, (abbreviation) => LEGAL_ENTITY_ABBREVIATIONS[abbreviation])
    .toLowerCase();
}

const LEADING_POSTAL_CODE = /^〒?\s*(\d{3}\s*[-‐‑‒–—―−ー－]?\s*\d{4})\s*/;

export function payeeFormInputFromIssuer(issuer: ReceiptIssuer): PayeeFormInput {
  const rawAddress = (issuer.address ?? "").normalize("NFKC").trim();
  const postal = LEADING_POSTAL_CODE.exec(rawAddress);
  const postalCode = postal ? normalizePostalCode(postal[1]) : null;
  const address = postal && postalCode ? rawAddress.slice(postal[0].length).trim() : rawAddress;
  const invoice = normalizeInvoiceRegistrationNumber(issuer.invoice_registration_number ?? "");
  return {
    name: issuer.name ?? "",
    postalCode: postalCode ?? "",
    address,
    invoiceRegistrationNumber: invoice ?? "",
  };
}

export function payeeSearchQueryFromEntries(
  entries: readonly { issuer: Pick<ReceiptIssuer, "name"> | null }[],
): string {
  for (const entry of entries) {
    const name = entry.issuer?.name?.trim();
    if (name) return name;
  }
  return "";
}

export function newPayeeFromIssuer(issuer: ReceiptIssuer | null): PayeeInput | null {
  if (issuer === null) return null;
  const validated = validatePayeeInput(payeeFormInputFromIssuer(issuer));
  return validated.status === "valid" ? validated.value : null;
}

export function validatePayeeInput(input: PayeeFormInput): ResearchFundResult<PayeeInput> {
  const name = input.name.trim();
  if (name.length === 0)
    return invalidResearchFundResult(
      "name",
      RF_ERROR_CODES.INVALID_PAYEE,
      "支払先の名称を入力してください",
    );
  if (name.length > PAYEE_NAME_MAX_LENGTH)
    return invalidResearchFundResult(
      "name",
      RF_ERROR_CODES.INVALID_PAYEE,
      `支払先の名称は${PAYEE_NAME_MAX_LENGTH}文字以内で入力してください`,
    );
  const postalCode = normalizePostalCode(input.postalCode);
  if (postalCode === undefined)
    return invalidResearchFundResult(
      "postalCode",
      RF_ERROR_CODES.INVALID_PAYEE,
      "郵便番号は7桁の数字で入力してください（例: 123-4567）",
    );
  const address = input.address.trim();
  if (address.length > PAYEE_ADDRESS_MAX_LENGTH)
    return invalidResearchFundResult(
      "address",
      RF_ERROR_CODES.INVALID_PAYEE,
      `住所は${PAYEE_ADDRESS_MAX_LENGTH}文字以内で入力してください`,
    );
  const invoiceRegistrationNumber = normalizeInvoiceRegistrationNumber(
    input.invoiceRegistrationNumber,
  );
  if (invoiceRegistrationNumber === undefined)
    return invalidResearchFundResult(
      "invoiceRegistrationNumber",
      RF_ERROR_CODES.INVALID_PAYEE,
      "インボイス登録番号は T に続く13桁の数字で入力してください",
    );
  return { status: "valid", value: { name, postalCode, address, invoiceRegistrationNumber } };
}

export function payeeAccessRejection(
  payee: Pick<Payee, "politicianId"> | null,
  politicianId: string,
): string | null {
  if (payee === null || payee.politicianId !== politicianId) return "支払先が見つかりません";
  return null;
}

interface PayeeLinkableEntry {
  id: string;
  source: "scan" | "manual" | "grant";
  documentId: string | null;
}

export function withSameDocumentEntries<T extends PayeeLinkableEntry>(
  selected: readonly T[],
  all: readonly T[],
): T[] {
  const documentIds = new Set(
    selected.flatMap((entry) => (entry.documentId === null ? [] : [entry.documentId])),
  );
  const siblings = all.filter(
    (entry) =>
      entry.source !== "grant" && entry.documentId !== null && documentIds.has(entry.documentId),
  );
  return [...new Map([...selected, ...siblings].map((entry) => [entry.id, entry])).values()];
}

export function isPayeeUnset(entry: {
  source: PayeeLinkableEntry["source"];
  payeeId: string | null;
}) {
  return entry.source !== "grant" && entry.payeeId === null;
}

export function sortPayees<T extends Pick<Payee, "name" | "address">>(payees: readonly T[]): T[] {
  return [...payees].sort(
    (a, b) => a.name.localeCompare(b.name, "ja") || a.address.localeCompare(b.address, "ja"),
  );
}

export interface PayeeLink {
  payeeId: string;
  source: PayeeLinkSource;
}

interface PayeeLinkRecord {
  payeeId: string | null;
  source: PayeeLinkSource | null;
  confidence: null;
  reason: null;
}

export function manualPayeeLink(payeeId: string | null): PayeeLinkRecord {
  return {
    payeeId,
    source: payeeId === null ? null : "manual",
    confidence: null,
    reason: null,
  };
}

export function inheritedPayeeLink(
  rows: readonly { payeeId: string | null; payeeLinkSource: PayeeLinkSource | null }[],
): PayeeLink | null {
  const distinct = new Set(rows.map((row) => row.payeeId));
  const [payeeId] = distinct;
  if (distinct.size !== 1 || !payeeId) return null;
  const sources = new Set(rows.map((row) => row.payeeLinkSource ?? "manual"));
  const [first] = sources;
  return { payeeId, source: sources.has("manual") || !first ? "manual" : first };
}

export function rereadPayeeLink(
  inherited: PayeeLink | null,
  matchedPayeeId: string | null,
): PayeeLink | null {
  if (inherited?.source === "manual") return inherited;
  if (matchedPayeeId !== null) return { payeeId: matchedPayeeId, source: "rule" };
  return inherited;
}

export interface PayeeDeletionImpact {
  publishedCount: number;
  unlinkedCount: number;
}

export type PayeeDeletionResult =
  | { status: "deleted"; unlinkedCount: number }
  | { status: "not-found" }
  | { status: "published"; publishedCount: number };

export function payeeDeletionRejection(impact: Pick<PayeeDeletionImpact, "publishedCount">) {
  if (impact.publishedCount === 0) return null;
  return `公開中の仕訳（${impact.publishedCount}件）に紐づいているため削除できません。先に仕訳の支払先を付け替えるか、公開を取り下げてください`;
}

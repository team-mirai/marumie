import { DocumentFormat } from "@/server/contexts/research-fund/domain/models/document-format";
import type { JournalEntry } from "@/server/contexts/research-fund/domain/models/journal-entry";
import {
  isReceiptAbsenceReasonMissing,
  isReceiptMissing,
} from "@/server/contexts/research-fund/domain/models/receipt-absence";
import {
  awaitsReceiptNumber,
  isReceiptNumberedEntry,
} from "@/server/contexts/research-fund/domain/models/receipt-number";

export const PARLIAMENT_HOUSES = ["representatives", "councillors"] as const;
export type ParliamentHouse = (typeof PARLIAMENT_HOUSES)[number];

export const PARLIAMENT_HOUSE_LABELS: Record<ParliamentHouse, string> = {
  representatives: "衆議院",
  councillors: "参議院",
};

export function isParliamentHouse(value: string): value is ParliamentHouse {
  return (PARLIAMENT_HOUSES as readonly string[]).includes(value);
}

export interface SubmissionLedgerEntry {
  readonly id: string;
  readonly entryDate: string;
  readonly status: JournalEntry["status"];
  readonly source: "scan" | "manual";
  readonly legalLabel: string | null;
  readonly description: string;
  readonly amount: number;
  readonly payeeName: string | null;
  readonly payeeAddress: string | null;
  readonly note: string | null;
  readonly documentId: string | null;
  readonly receiptNumber: number | null;
  readonly documentMime: string | null;
  readonly receiptAbsent: boolean;
  readonly receiptAbsenceReason: string | null;
}

export interface SubmissionLedgerBook {
  readonly politicianSlug: string;
  readonly financialYear: number;
}

const RECEIPT_ABSENT = "徴難";

function receiptNumberOf(entry: SubmissionLedgerEntry): number | null {
  return isReceiptNumberedEntry(entry) ? entry.receiptNumber : null;
}

export function receiptNumberCell(entry: SubmissionLedgerEntry): string | null {
  if (entry.receiptAbsent) return RECEIPT_ABSENT;
  const receiptNumber = receiptNumberOf(entry);
  return receiptNumber === null ? null : String(receiptNumber);
}

export function receiptPresenceCell(entry: SubmissionLedgerEntry): string {
  return entry.receiptAbsent || entry.documentId === null ? "無" : "有";
}

export function receiptImageFilename(
  entry: SubmissionLedgerEntry,
  book: SubmissionLedgerBook,
): string | null {
  const receiptNumber = receiptNumberOf(entry);
  if (receiptNumber === null) return null;
  const extension =
    entry.documentMime === null ? null : DocumentFormat.extension(entry.documentMime);
  if (!extension) return null;
  const number = String(receiptNumber).padStart(4, "0");
  return `${book.politicianSlug}_${book.financialYear}_${number}.${extension}`;
}

type Column = (entry: SubmissionLedgerEntry, book: SubmissionLedgerBook) => string | number | null;
const blank: Column = () => null;
const PAYEE_NAME_HEADER = "支出を受けた者の氏名（団体にあっては、その名称）";
const PAYEE_ADDRESS_HEADER = "支出を受けた者の住所（団体にあっては、主たる事務所の所在地）";

// why: 列の名前と順は、議員課が配る Excel の様式に合わせる
const COLUMNS: Record<ParliamentHouse, readonly (readonly [string, Column])[]> = {
  representatives: [
    ["支出項目", (e) => legalCategoryName(e.legalLabel)],
    ["支出の目的", (e) => e.description],
    ["金額", (e) => e.amount],
    ["年月日", (e) => e.entryDate],
    ["資金管理団体からの支出", blank],
    [PAYEE_NAME_HEADER, (e) => e.payeeName],
    [PAYEE_ADDRESS_HEADER, (e) => e.payeeAddress],
    ["備考", (e) => e.note],
    ["領収書等番号・徴難", receiptNumberCell],
    ["領収書等を徴し難かった事情", (e) => e.receiptAbsenceReason],
    ["メモ", blank],
  ],
  councillors: [
    ["支出項目", (e) => legalCategoryName(e.legalLabel)],
    ["支出の目的", (e) => e.description],
    ["金額", (e) => e.amount],
    ["年月日", (e) => e.entryDate],
    ["1万円超として扱う", blank],
    ["資金管理団体からの支出", blank],
    [PAYEE_NAME_HEADER, (e) => e.payeeName],
    [PAYEE_ADDRESS_HEADER, (e) => e.payeeAddress],
    ["備考", (e) => e.note],
    ["領収書有無", receiptPresenceCell],
    ["領収書等を徴し難かった事情", (e) => e.receiptAbsenceReason],
    ["メモ", blank],
    ["特記事項", blank],
    ["領収書画像ファイル名", receiptImageFilename],
  ],
};

export function submissionLedgerHeaders(house: ParliamentHouse): string[] {
  return COLUMNS[house].map(([header]) => header);
}

// why: 表計算ソフトはこれらの文字で始まるセルを数式として評価するので、先頭に ' を付けて文字列のまま開かせる
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function submissionLedgerRow(
  house: ParliamentHouse,
  entry: SubmissionLedgerEntry,
  book: SubmissionLedgerBook,
): string[] {
  return COLUMNS[house].map(([, column]) => {
    const value = column(entry, book);
    if (value === null) return "";
    if (typeof value === "number") return String(value);
    return FORMULA_PREFIX.test(value) ? `'${value}` : value;
  });
}

export function legalCategoryNumber(legalLabel: string | null): number | null {
  const code = legalLabel?.codePointAt(0);
  if (code === undefined || code < 0x2460 || code > 0x2473) return null;
  return code - 0x2460 + 1;
}

export function legalCategoryName(legalLabel: string | null): string | null {
  return legalLabel?.replace(/^[\u2460-\u2473]\s*/u, "") ?? null;
}

function compareNullsLast(a: number | null, b: number | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a - b;
}

function compareIds(a: string, b: string): number {
  return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
}

interface SubmissionOrderKey {
  readonly legalCategory: number | null;
  readonly date: string;
  readonly receiptNumber: number | null;
}

export function compareSubmissionOrder(a: SubmissionOrderKey, b: SubmissionOrderKey): number {
  return (
    compareNullsLast(a.legalCategory, b.legalCategory) ||
    a.date.localeCompare(b.date) ||
    compareNullsLast(a.receiptNumber, b.receiptNumber)
  );
}

function submissionOrderKey(entry: SubmissionLedgerEntry): SubmissionOrderKey {
  return {
    legalCategory: legalCategoryNumber(entry.legalLabel),
    date: entry.entryDate,
    receiptNumber: entry.receiptNumber,
  };
}

export function sortSubmissionLedgerEntries(
  entries: readonly SubmissionLedgerEntry[],
): SubmissionLedgerEntry[] {
  return [...entries].sort(
    (a, b) =>
      compareSubmissionOrder(submissionOrderKey(a), submissionOrderKey(b)) ||
      compareIds(a.id, b.id),
  );
}

function escapeCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

export function buildSubmissionLedgerCsv(
  house: ParliamentHouse,
  book: SubmissionLedgerBook,
  entries: readonly SubmissionLedgerEntry[],
): string {
  const rows = [
    submissionLedgerHeaders(house),
    ...sortSubmissionLedgerEntries(entries).map((entry) => submissionLedgerRow(house, entry, book)),
  ];
  // why: Excel は BOM の無い UTF-8 の CSV を文字化けさせる
  return `﻿${rows.map((row) => row.map(escapeCell).join(",")).join("\r\n")}\r\n`;
}

export function submissionLedgerFilename(house: ParliamentHouse, financialYear: number): string {
  return `research_fund_ledger_${financialYear}_${house}.csv`;
}

type SubmissionLedgerIssue =
  "payee-missing" | "receipt-missing" | "receipt-absence-reason-missing" | "receipt-number-missing";
export const SUBMISSION_LEDGER_ISSUE_LABELS: Record<SubmissionLedgerIssue, string> = {
  "payee-missing": "支払先が未設定",
  "receipt-missing": "書類が無く、徴難でもない",
  "receipt-absence-reason-missing": "徴難だが徴し難かった事情が未入力",
  "receipt-number-missing": "書類の領収書等番号が未採番",
};

interface SubmissionLedgerWarning {
  readonly entry: SubmissionLedgerEntry;
  readonly issues: readonly SubmissionLedgerIssue[];
}

export function submissionLedgerWarnings(
  entries: readonly SubmissionLedgerEntry[],
): SubmissionLedgerWarning[] {
  return entries.flatMap((entry) => {
    const issues: SubmissionLedgerIssue[] = [];
    if (entry.payeeName === null) issues.push("payee-missing");
    if (isReceiptMissing(entry)) issues.push("receipt-missing");
    if (isReceiptAbsenceReasonMissing(entry)) issues.push("receipt-absence-reason-missing");
    if (awaitsReceiptNumber(entry)) issues.push("receipt-number-missing");
    return issues.length ? [{ entry, issues }] : [];
  });
}

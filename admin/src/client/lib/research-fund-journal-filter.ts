import { MASKING_REVIEW_STATE_LABELS } from "@/client/lib/masking-review-state-label";
import {
  isSettledAdvance,
  isUnsettledAdvance,
} from "@/server/contexts/research-fund/domain/models/advance";
import type { DocumentMasking } from "@/server/contexts/research-fund/domain/models/document-masking";
import {
  isAccountUnconfirmed,
  type ReviewEntry,
} from "@/server/contexts/research-fund/domain/models/journal-review";
import { MaskingReview } from "@/server/contexts/research-fund/domain/models/masking-review";
import {
  isPayeeUnset,
  sortPayees,
  type PayeeSummary,
} from "@/server/contexts/research-fund/domain/models/payee";
import { isReceiptMissing } from "@/server/contexts/research-fund/domain/models/receipt-absence";
import { RECEIPT_CATEGORIES } from "@/server/contexts/research-fund/domain/models/receipt-categories";

type JournalStatusFilter = "all" | ReviewEntry["status"];

export type JournalFilterKey =
  "month" | "receipt" | "payee" | "settlement" | "advancer" | "account";

export interface JournalListFilter {
  status: JournalStatusFilter;
  query: string;
  values: Readonly<Record<JournalFilterKey, readonly string[]>>;
  entryIds: readonly string[];
}

interface JournalFilterContext {
  payees: readonly PayeeSummary[];
  maskings: Readonly<Record<string, DocumentMasking>>;
}

export interface JournalFilterOption {
  value: string;
  label: string;
  count: number;
  needsAction: boolean;
  amount?: number;
}

export type JournalFilterOptions = Record<JournalFilterKey, JournalFilterOption[]>;

export const EMPTY_JOURNAL_FILTER: JournalListFilter = {
  status: "all",
  query: "",
  values: { month: [], receipt: [], payee: [], settlement: [], advancer: [], account: [] },
  entryIds: [],
};

export function journalEntryIdsOf(
  param: string | readonly string[] | undefined,
): readonly string[] {
  if (param === undefined) return [];
  const ids = (typeof param === "string" ? [param] : param).flatMap((value) => value.split(","));
  return [...new Set(ids.filter((id) => /^[1-9]\d*$/.test(id)))];
}

const FILTER_KEYS = Object.keys(EMPTY_JOURNAL_FILTER.values) as JournalFilterKey[];

const PAYEE_UNSET = "unset";
const DELETED_PAYEE_LABEL = "削除済みの支払先";
const RECEIPT_MISSING = "missing";
const RECEIPT_ABSENT = "absent";
const UNSETTLED = "unsettled";
const SETTLED = "settled";
const UNCONFIRMED_ACCOUNT_LABEL = "要確認";
const GRANT_ACCOUNT_LABEL = "支給";

const RECEIPT_LABELS: Record<string, string> = {
  unconfirmed: MASKING_REVIEW_STATE_LABELS.unconfirmed,
  failed: MASKING_REVIEW_STATE_LABELS.failed,
  [RECEIPT_MISSING]: "書類なし・徴難なし",
  confirmed: MASKING_REVIEW_STATE_LABELS.confirmed,
  pending: MASKING_REVIEW_STATE_LABELS.pending,
  running: MASKING_REVIEW_STATE_LABELS.running,
  revising: MASKING_REVIEW_STATE_LABELS.revising,
  [RECEIPT_ABSENT]: "徴難",
};
const SETTLEMENT_LABELS: Record<string, string> = { [UNSETTLED]: "未精算", [SETTLED]: "精算済" };
const ACCOUNT_LABELS: string[] = [
  UNCONFIRMED_ACCOUNT_LABEL,
  GRANT_ACCOUNT_LABEL,
  ...Object.values(RECEIPT_CATEGORIES).map((category) => category.label),
];

const NEEDS_ACTION: Record<JournalFilterKey, readonly string[]> = {
  month: [],
  receipt: ["unconfirmed", "failed", RECEIPT_MISSING],
  payee: [PAYEE_UNSET],
  settlement: [UNSETTLED],
  advancer: [],
  account: [],
};

export function journalAccountLabel(entry: Pick<ReviewEntry, "source" | "accountKey">): string {
  if (entry.source === "grant") return GRANT_ACCOUNT_LABEL;
  const label = RECEIPT_CATEGORIES[entry.accountKey as keyof typeof RECEIPT_CATEGORIES]?.label;
  return isAccountUnconfirmed(entry.accountKey) || label === undefined
    ? UNCONFIRMED_ACCOUNT_LABEL
    : label;
}

function receiptValuesOf(
  entry: ReviewEntry,
  maskings: JournalFilterContext["maskings"],
): readonly string[] {
  const values: string[] = [];
  if (entry.documentId !== null) values.push(MaskingReview.stateOf(maskings[entry.documentId]));
  if (isReceiptMissing(entry)) values.push(RECEIPT_MISSING);
  if (entry.receiptAbsent) values.push(RECEIPT_ABSENT);
  return values;
}

function valuesOf(
  entry: ReviewEntry,
  key: JournalFilterKey,
  maskings: JournalFilterContext["maskings"],
): readonly string[] {
  switch (key) {
    case "month":
      return [entry.entryDate.slice(5, 7)];
    case "receipt":
      return receiptValuesOf(entry, maskings);
    case "payee":
      if (isPayeeUnset(entry)) return [PAYEE_UNSET];
      return entry.source === "grant" || entry.payeeId === null ? [] : [entry.payeeId];
    case "settlement":
      if (isUnsettledAdvance(entry)) return [UNSETTLED];
      return isSettledAdvance(entry) ? [SETTLED] : [];
    case "advancer":
      return entry.advancedBy === null ? [] : [entry.advancedBy];
    case "account":
      return [journalAccountLabel(entry)];
  }
}

function matchesQuery(
  entry: ReviewEntry,
  needle: string,
  payeeNames: ReadonlyMap<string, string>,
): boolean {
  if (needle === "") return true;
  const payeeName =
    entry.source !== "grant" && entry.payeeId !== null ? payeeNames.get(entry.payeeId) : undefined;
  return [journalAccountLabel(entry), entry.description, payeeName].some((text) =>
    text?.toLowerCase().includes(needle),
  );
}

export function filterJournalEntries(
  entries: readonly ReviewEntry[],
  filter: JournalListFilter,
  { payees, maskings }: JournalFilterContext,
): ReviewEntry[] {
  const payeeNames = new Map(payees.map((payee) => [payee.id, payee.name]));
  const needle = filter.query.trim().toLowerCase();
  return entries.filter(
    (entry) =>
      (filter.status === "all" || entry.status === filter.status) &&
      (filter.entryIds.length === 0 || filter.entryIds.includes(entry.id)) &&
      FILTER_KEYS.every(
        (key) =>
          filter.values[key].length === 0 ||
          valuesOf(entry, key, maskings).some((value) => filter.values[key].includes(value)),
      ) &&
      matchesQuery(entry, needle, payeeNames),
  );
}

function payeeLabels(payees: readonly PayeeSummary[]): Map<string, string> {
  const names = new Map<string, number>();
  for (const { name } of payees) names.set(name, (names.get(name) ?? 0) + 1);
  return new Map([
    [PAYEE_UNSET, "未設定"],
    ...sortPayees(payees).map(({ id, name, address }): [string, string] => [
      id,
      (names.get(name) ?? 0) > 1 ? `${name}（${address || "住所なし"}）` : name,
    ]),
  ]);
}

function candidatesOf(
  key: JournalFilterKey,
  present: readonly string[],
  payees: readonly PayeeSummary[],
): Map<string, string> {
  switch (key) {
    case "month":
      return new Map([...present].sort().map((value) => [value, `${Number(value)}月`]));
    case "receipt":
      return new Map(Object.entries(RECEIPT_LABELS));
    case "payee": {
      const labels = payeeLabels(payees);
      const deleted = present.filter((value) => !labels.has(value));
      return new Map([
        ...labels,
        ...deleted.map((value): [string, string] => [value, DELETED_PAYEE_LABEL]),
      ]);
    }
    case "settlement":
      return new Map(Object.entries(SETTLEMENT_LABELS));
    case "advancer":
      return new Map(
        [...present].sort((a, b) => a.localeCompare(b, "ja")).map((value) => [value, value]),
      );
    case "account":
      return new Map(ACCOUNT_LABELS.map((label) => [label, label]));
  }
}

export function journalFilterOptions(
  entries: readonly ReviewEntry[],
  filter: JournalListFilter,
  { payees, maskings }: JournalFilterContext,
): JournalFilterOptions {
  const optionsOf = (key: JournalFilterKey): JournalFilterOption[] => {
    const counts = new Map(filter.values[key].map((value) => [value, 0]));
    for (const entry of entries)
      for (const value of valuesOf(entry, key, maskings))
        counts.set(value, (counts.get(value) ?? 0) + 1);
    return [...candidatesOf(key, [...counts.keys()], payees)].flatMap(([value, label]) => {
      const count = counts.get(value);
      if (count === undefined) return [];
      const needsAction = NEEDS_ACTION[key].includes(value);
      if (value !== UNSETTLED || key !== "settlement")
        return [{ value, label, count, needsAction }];
      const amount = entries
        .filter((entry) => isUnsettledAdvance(entry))
        .reduce((sum, entry) => sum + entry.amount, 0);
      return [{ value, label, count, needsAction, amount }];
    });
  };
  return {
    month: optionsOf("month"),
    receipt: optionsOf("receipt"),
    payee: optionsOf("payee"),
    settlement: optionsOf("settlement"),
    advancer: optionsOf("advancer"),
    account: optionsOf("account"),
  };
}

export function toggleJournalFilterValue(
  filter: JournalListFilter,
  key: JournalFilterKey,
  value: string,
): JournalListFilter {
  const current = filter.values[key];
  const next = current.includes(value)
    ? current.filter((selected) => selected !== value)
    : [...current, value];
  return { ...filter, values: { ...filter.values, [key]: next } };
}

export function clearJournalFilterValues(
  filter: JournalListFilter,
  keys: readonly JournalFilterKey[],
): JournalListFilter {
  const cleared = Object.fromEntries(keys.map((key) => [key, []]));
  return { ...filter, values: { ...filter.values, ...cleared } };
}

export function hasJournalFilter(filter: JournalListFilter): boolean {
  return (
    filter.status !== "all" ||
    filter.query !== "" ||
    filter.entryIds.length > 0 ||
    FILTER_KEYS.some((key) => filter.values[key].length > 0)
  );
}

export function formatMonths(values: readonly string[]): string {
  const months = [...new Set(values.map(Number))].sort((a, b) => a - b);
  const runs: { from: number; to: number }[] = [];
  for (const month of months) {
    const last = runs.at(-1);
    if (last && last.to + 1 === month) last.to = month;
    else runs.push({ from: month, to: month });
  }
  return runs.map(({ from, to }) => (from === to ? `${from}月` : `${from}〜${to}月`)).join("、");
}

export function summarizeJournalFilterValues(
  filter: JournalListFilter,
  keys: readonly JournalFilterKey[],
  options: JournalFilterOptions,
): string {
  return keys
    .flatMap((key) => {
      const selected = filter.values[key];
      if (selected.length === 0) return [];
      if (key === "month") return [formatMonths(selected)];
      return [
        options[key]
          .filter((option) => selected.includes(option.value))
          .map((option) => option.label)
          .join("、"),
      ];
    })
    .join("／");
}

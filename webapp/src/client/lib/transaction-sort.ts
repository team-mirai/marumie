export type TransactionSort = "new" | "old" | "expDesc" | "incDesc" | "amountDesc" | "amountAsc";

export const TRANSACTION_SORT_TABS: readonly { id: TransactionSort; label: string }[] = [
  { id: "new", label: "新しい順" },
  { id: "old", label: "古い順" },
  { id: "expDesc", label: "支出が多い順" },
  { id: "incDesc", label: "収入が多い順" },
];

export function toggleDateSort(sort: TransactionSort): TransactionSort {
  return sort === "new" ? "old" : "new";
}

export function toggleAmountSort(sort: TransactionSort): TransactionSort {
  return sort === "amountDesc" ? "amountAsc" : "amountDesc";
}

export interface ColumnSortState {
  ariaSort: "ascending" | "descending" | "none";
  label: string;
  active: boolean;
  flipped: boolean;
}

export function dateColumnSortState(sort: TransactionSort): ColumnSortState {
  const active = sort === "new" || sort === "old";
  const current =
    sort === "new" ? "今は新しい順" : sort === "old" ? "今は古い順" : "今は日付順ではありません";
  return {
    ariaSort: sort === "new" ? "descending" : sort === "old" ? "ascending" : "none",
    label: `日付で並び替え（${current}）`,
    active,
    flipped: sort === "old",
  };
}

export function amountColumnSortState(sort: TransactionSort): ColumnSortState {
  const active = sort === "amountDesc" || sort === "amountAsc";
  const states: Record<
    TransactionSort,
    { ariaSort: ColumnSortState["ariaSort"]; current: string }
  > = {
    amountDesc: { ariaSort: "descending", current: "今は大きい順" },
    amountAsc: { ariaSort: "ascending", current: "今は小さい順" },
    expDesc: { ariaSort: "ascending", current: "今は支出が多い順" },
    incDesc: { ariaSort: "descending", current: "今は収入が多い順" },
    new: { ariaSort: "none", current: "今は金額順ではありません" },
    old: { ariaSort: "none", current: "今は金額順ではありません" },
  };
  const { ariaSort, current } = states[sort];
  return {
    ariaSort,
    label: `金額で並び替え（${current}）`,
    active,
    flipped: sort === "amountAsc",
  };
}

const SORT_BY_PARAMS: Record<string, TransactionSort> = {
  "date:desc": "new",
  "date:asc": "old",
  "amount:desc": "amountDesc",
  "amount:asc": "amountAsc",
  "expense:desc": "expDesc",
  "income:desc": "incDesc",
};

const PARAMS_BY_SORT: Record<TransactionSort, { sort: string; order: "asc" | "desc" }> = {
  new: { sort: "date", order: "desc" },
  old: { sort: "date", order: "asc" },
  amountDesc: { sort: "amount", order: "desc" },
  amountAsc: { sort: "amount", order: "asc" },
  expDesc: { sort: "expense", order: "desc" },
  incDesc: { sort: "income", order: "desc" },
};

export function parseTransactionSort(sort: string | undefined, order: string | undefined) {
  return SORT_BY_PARAMS[`${sort ?? "date"}:${order ?? "desc"}`] ?? "new";
}

export function transactionSortParams(sort: TransactionSort): {
  sort: string;
  order: "asc" | "desc";
} {
  return PARAMS_BY_SORT[sort];
}

export function organizationTransactionsHref(slug: string, year: number, sort: TransactionSort) {
  const base = `/o/${slug}/${year}/transactions`;
  if (sort === "new") return base;
  const { sort: sortParam, order } = transactionSortParams(sort);
  return `${base}?sort=${sortParam}&order=${order}`;
}

const compare = (a: string | number, b: string | number) => (a < b ? -1 : a > b ? 1 : 0);

export function sortTransactionRows<T>(
  rows: readonly T[],
  sort: TransactionSort,
  keys: { date: (row: T) => string | number; signedAmount: (row: T) => number },
): T[] {
  const { date, signedAmount } = keys;
  const comparators: Record<TransactionSort, (a: T, b: T) => number> = {
    new: (a, b) => compare(date(b), date(a)),
    old: (a, b) => compare(date(a), date(b)),
    expDesc: (a, b) => signedAmount(a) - signedAmount(b),
    incDesc: (a, b) => signedAmount(b) - signedAmount(a),
    amountDesc: (a, b) => Math.abs(signedAmount(b)) - Math.abs(signedAmount(a)),
    amountAsc: (a, b) => Math.abs(signedAmount(a)) - Math.abs(signedAmount(b)),
  };
  return [...rows].sort(comparators[sort]);
}

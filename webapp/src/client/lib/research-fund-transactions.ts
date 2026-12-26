import {
  parseTransactionSort,
  sortTransactionRows,
  transactionSortParams,
  type TransactionSort,
} from "@/client/lib/transaction-sort";
import type {
  ResearchFundCategoryView,
  ResearchFundExpenseView,
} from "@/server/contexts/research-fund/domain/models/research-fund-page";

const RESEARCH_FUND_TRANSACTIONS_PER_PAGE = 50;

export function formatResearchFundDate(date: string): string {
  const [year, month, day] = date.split("-");
  return `${year}.${Number(month)}.${Number(day)}`;
}

function signedAmount(row: ResearchFundExpenseView): number {
  return row.kind === "grant" ? row.amount : -row.amount;
}

export function sortResearchFundExpenses(
  rows: readonly ResearchFundExpenseView[],
  sort: TransactionSort,
): ResearchFundExpenseView[] {
  return sortTransactionRows(rows, sort, { date: (row) => row.date, signedAmount });
}

export function filterResearchFundExpenses(
  rows: readonly ResearchFundExpenseView[],
  categories: readonly string[],
): ResearchFundExpenseView[] {
  if (categories.length === 0) return [...rows];
  const selected = new Set(categories);
  return rows.filter((row) => selected.has(row.accountKey));
}

export interface ResearchFundCategoryOption {
  key: string;
  category: ResearchFundCategoryView;
}

export function researchFundCategoryOptions(
  rows: readonly ResearchFundExpenseView[],
): ResearchFundCategoryOption[] {
  const options = new Map<
    string,
    { option: ResearchFundCategoryOption; legal: string; isGrant: boolean }
  >();
  for (const row of rows) {
    if (!options.has(row.accountKey)) {
      options.set(row.accountKey, {
        option: { key: row.accountKey, category: row.detailed },
        legal: row.accountLegalLabel,
        isGrant: row.kind === "grant",
      });
    }
  }
  return [...options.values()]
    .sort(
      (a, b) =>
        Number(b.isGrant) - Number(a.isGrant) ||
        (a.legal < b.legal ? -1 : a.legal > b.legal ? 1 : 0),
    )
    .map((entry) => entry.option);
}

export interface ResearchFundTransactionsQuery {
  categories: string[];
  sort: TransactionSort;
  page: number;
}

type SearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parseResearchFundTransactionsQuery(
  params: SearchParams,
): ResearchFundTransactionsQuery {
  const categories = (firstParam(params.categories) ?? "")
    .split(",")
    .map((key) => key.trim())
    .filter(Boolean);
  const page = Number.parseInt(firstParam(params.page) ?? "1", 10);
  return {
    categories: [...new Set(categories)],
    sort: parseTransactionSort(firstParam(params.sort), firstParam(params.order)),
    page: Number.isFinite(page) && page >= 1 ? page : 1,
  };
}

export function resolveResearchFundCategories(
  categories: readonly string[],
  options: readonly ResearchFundCategoryOption[],
): string[] {
  const selected = new Set(categories);
  return options.map((option) => option.key).filter((key) => selected.has(key));
}

export function researchFundTransactionsHref(
  slug: string,
  financialYear: number,
  query: ResearchFundTransactionsQuery,
): string {
  const params: string[] = [];
  if (query.categories.length > 0) {
    params.push(`categories=${query.categories.map(encodeURIComponent).join(",")}`);
  }
  if (query.sort !== "new") {
    const { sort, order } = transactionSortParams(query.sort);
    params.push(`sort=${sort}`, `order=${order}`);
  }
  if (query.page > 1) params.push(`page=${query.page}`);
  const path = `/p/${encodeURIComponent(slug)}/${financialYear}/transactions`;
  return params.length > 0 ? `${path}?${params.join("&")}` : path;
}

interface ResearchFundTransactionsPage {
  rows: ResearchFundExpenseView[];
  page: number;
  totalPages: number;
  from: number;
  to: number;
}

export function paginateResearchFundExpenses(
  rows: readonly ResearchFundExpenseView[],
  page: number,
  perPage: number = RESEARCH_FUND_TRANSACTIONS_PER_PAGE,
): ResearchFundTransactionsPage {
  const totalPages = Math.max(1, Math.ceil(rows.length / perPage));
  const current = Math.min(Math.max(1, Math.floor(page)), totalPages);
  const start = (current - 1) * perPage;
  const pageRows = rows.slice(start, start + perPage);
  return {
    rows: pageRows,
    page: current,
    totalPages,
    from: pageRows.length > 0 ? start + 1 : 0,
    to: start + pageRows.length,
  };
}

export function researchFundPagerItems(current: number, totalPages: number): (number | "…")[] {
  const items: (number | "…")[] = [];
  for (let page = 1; page <= totalPages; page++) {
    if (page === 1 || page === totalPages || Math.abs(page - current) <= 1) {
      items.push(page);
    } else if (items[items.length - 1] !== "…") {
      items.push("…");
    }
  }
  return items;
}

export function sumResearchFundTransactions(rows: readonly ResearchFundExpenseView[]): {
  income: number;
  expense: number;
} {
  let income = 0;
  let expense = 0;
  for (const row of rows) {
    if (row.kind === "grant") income += row.amount;
    else expense += row.amount;
  }
  return { income, expense };
}

export function researchFundTransactionsSummary({
  from,
  to,
  total,
  income,
  expense,
  filtered,
}: {
  from: number;
  to: number;
  total: number;
  income: number;
  expense: number;
  filtered: boolean;
}): string {
  return `${from}〜${to} / ${total}件を表示中　入金 ${income.toLocaleString("ja-JP")}円・出金 ${expense.toLocaleString("ja-JP")}円${
    filtered ? "（絞り込み中）" : ""
  }`;
}

export const RESEARCH_FUND_PREVIEW_COUNT = 6;

export function formatResearchFundGroupNumber(number: number): string {
  return String(number).padStart(2, "0");
}

export function filterResearchFundGroupRows(
  expenses: readonly ResearchFundExpenseView[],
  groupId: string,
): ResearchFundExpenseView[] {
  return expenses.filter((expense) => expense.groupId === groupId);
}

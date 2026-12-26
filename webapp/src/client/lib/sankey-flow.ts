import { SANKEY_OTHER_LABEL, type SankeyData, type SankeyNode } from "@/types/sankey";

export const SANKEY_PREVIOUS_BALANCE_LABEL = "昨年からの現金残高";
const SANKEY_BALANCE_LABEL = "現金残高";
const SANKEY_PROCESSING_LABEL = "(仕訳中)";

export interface SankeyFlowItem {
  label: string;
  value: number;
  subs?: SankeyFlowItem[];
}

export interface SankeyFlow {
  incomes: SankeyFlowItem[];
  expenses: SankeyFlowItem[];
  balance: { label: string; value: number } | null;
  total: number;
}

interface ToSankeyFlowOptions {
  balanceLabel?: string;
  groupExpensesAs?: string;
}

function sumLinks(data: SankeyData, predicate: (link: SankeyData["links"][number]) => boolean) {
  return data.links.filter(predicate).reduce((sum, link) => sum + link.value, 0);
}

function labelOf(node: SankeyNode): string {
  return node.label ?? node.id;
}

function sortByValue<T extends { label: string; value: number }>(
  items: T[],
  sinks: ((label: string) => boolean)[] = [],
): T[] {
  const rank = (label: string) => {
    const i = sinks.findIndex((match) => match(label));
    return i < 0 ? -1 : i;
  };
  return [...items].sort(
    (a, b) => rank(a.label) - rank(b.label) || b.value - a.value || compareLabel(a.label, b.label),
  );
}

// why: localeCompare は実行環境の ICU で結果が変わりうる
function compareLabel(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function sortSubs(items: SankeyFlowItem[]): SankeyFlowItem[] {
  return sortByValue(items, [(label) => label.includes("その他"), (label) => label === "収支"]);
}

export function toSankeyFlow(data: SankeyData, options: ToSankeyFlowOptions = {}): SankeyFlow {
  const balanceLabel = options.balanceLabel ?? SANKEY_BALANCE_LABEL;
  const total = data.nodes.find((node) => node.nodeType === "total");
  if (!total) return { incomes: [], expenses: [], balance: null, total: 0 };

  const subsOf = (parent: SankeyNode, side: "income" | "expense"): SankeyFlowItem[] | undefined => {
    const subs = data.nodes
      .filter((node) => node.nodeType === `${side}-sub`)
      .map((node) => ({
        label: labelOf(node),
        value: sumLinks(data, (link) =>
          side === "income"
            ? link.source === node.id && link.target === parent.id
            : link.source === parent.id && link.target === node.id,
        ),
      }))
      .filter((sub) => sub.value > 0);
    return subs.length > 0 ? sortSubs(subs) : undefined;
  };

  const incomes = sortByValue(
    data.nodes
      .filter((node) => node.nodeType === "income")
      .map((node) => ({
        label: labelOf(node),
        value: sumLinks(data, (link) => link.source === node.id && link.target === total.id),
        subs: subsOf(node, "income"),
      }))
      .filter((item) => item.value > 0),
    [(label) => label === SANKEY_PREVIOUS_BALANCE_LABEL],
  );

  const outs = data.nodes
    .filter((node) => node.nodeType === "expense")
    .map((node) => ({
      label: labelOf(node),
      value: sumLinks(data, (link) => link.source === total.id && link.target === node.id),
      subs: subsOf(node, "expense"),
    }))
    .filter((item) => item.value > 0);
  const balanceItem = outs.find((item) => item.label === balanceLabel);
  const expenses = sortByValue(
    outs.filter((item) => item !== balanceItem),
    [(label) => label === SANKEY_OTHER_LABEL, (label) => label === SANKEY_PROCESSING_LABEL],
  );

  const grouped =
    options.groupExpensesAs && expenses.length > 0
      ? [
          {
            label: options.groupExpensesAs,
            value: expenses.reduce((sum, item) => sum + item.value, 0),
            subs: expenses.map(({ label, value }) => ({ label, value })),
          },
        ]
      : expenses;

  return {
    incomes,
    expenses: grouped,
    balance: balanceItem ? { label: balanceItem.label, value: balanceItem.value } : null,
    total: incomes.reduce((sum, item) => sum + item.value, 0),
  };
}

import {
  SANKEY_OTHER_LABEL,
  SANKEY_UNUSED_LABEL,
  type SankeyData,
  type SankeyNodeBreakdownItem,
} from "@/server/contexts/shared/domain/models/sankey-data";
import type {
  ResearchFundAggregation,
  ResearchFundCategoryTotal,
} from "@/shared/research-fund/aggregation";

const GRANT_NODE_LABEL = "公費から支給";

const OTHER_THRESHOLD_RATIO = 0.01;

const GRANT_NODE_ID = "income-grant";
const TOTAL_NODE_ID = "total";

interface SankeyItem {
  label: string;
  amount: number;
  count?: number;
  breakdown?: SankeyNodeBreakdownItem[];
}

export function buildResearchFundSankey(aggregation: ResearchFundAggregation): SankeyData {
  const granted = aggregation.kpi.granted;
  const categories = aggregation.categories.filter((category) => category.totalAmount > 0);
  if (granted <= 0 || categories.length === 0) return { nodes: [], links: [] };

  const expenses = categories.filter((category) => category.kind === "expense");
  const unused = categories.find((category) => category.kind === "unused");
  const items: SankeyItem[] = [
    ...groupSmallExpenses(expenses, granted),
    ...(unused ? [{ label: SANKEY_UNUSED_LABEL, amount: unused.totalAmount }] : []),
  ];

  return {
    nodes: [
      { id: GRANT_NODE_ID, label: GRANT_NODE_LABEL, nodeType: "income" },
      { id: TOTAL_NODE_ID, label: "合計", nodeType: "total" },
      ...items.map((item, index) => ({
        // why: Safari は SVG のグラデーションの ID に日本語が入ると正しく描けないので、日本語になりうるキーを使わず連番にする
        id: `expense-${index}`,
        label: item.label,
        nodeType: "expense" as const,
        ...(item.count !== undefined ? { count: item.count } : {}),
        ...(item.breakdown ? { breakdown: item.breakdown } : {}),
      })),
    ],
    links: [
      { source: GRANT_NODE_ID, target: TOTAL_NODE_ID, value: granted },
      ...items.map((item, index) => ({
        source: TOTAL_NODE_ID,
        target: `expense-${index}`,
        value: item.amount,
      })),
    ],
  };
}

function groupSmallExpenses(
  expenses: readonly ResearchFundCategoryTotal[],
  granted: number,
): SankeyItem[] {
  const sorted = [...expenses].sort((a, b) => b.totalAmount - a.totalAmount);
  const isSmall = (category: ResearchFundCategoryTotal) =>
    category.totalAmount < granted * OTHER_THRESHOLD_RATIO;
  const small = sorted.filter(isSmall);
  if (small.length < 2) {
    return sorted.map(toItem);
  }

  const grouped = sorted.filter(
    (category) => isSmall(category) || category.label === SANKEY_OTHER_LABEL,
  );
  const rest = sorted.filter((category) => !grouped.includes(category));
  return [
    ...rest.map(toItem),
    {
      label: SANKEY_OTHER_LABEL,
      amount: grouped.reduce((sum, category) => sum + category.totalAmount, 0),
      count: grouped.reduce((sum, category) => sum + category.count, 0),
      breakdown: grouped.map((category) => ({
        label: category.label,
        amount: category.totalAmount,
      })),
    },
  ];
}

function toItem(category: ResearchFundCategoryTotal): SankeyItem {
  return { label: category.label, amount: category.totalAmount, count: category.count };
}

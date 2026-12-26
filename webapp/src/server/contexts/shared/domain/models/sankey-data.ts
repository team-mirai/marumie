// why: 画面のコンポーネントからも読むので server-only を付けない（付けるとクライアントから読めなくなる）
export type SankeyNodeType = "income" | "income-sub" | "total" | "expense" | "expense-sub";

export interface SankeyNode {
  id: string;
  label?: string;
  nodeType?: SankeyNodeType;
  count?: number;
  breakdown?: SankeyNodeBreakdownItem[];
}

export interface SankeyNodeBreakdownItem {
  label: string;
  amount: number;
}

export const SANKEY_UNUSED_LABEL = "未使用・未処理";

export const SANKEY_OTHER_LABEL = "その他";

export interface SankeyLink {
  source: string;
  target: string;
  value: number;
}

export interface SankeyData {
  nodes: SankeyNode[];
  links: SankeyLink[];
  totalLatestBalance?: number;
}

export const SankeyData = {
  empty(): SankeyData {
    return { nodes: [], links: [] };
  },
};

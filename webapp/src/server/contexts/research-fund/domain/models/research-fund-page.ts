import type { ResearchFundReceiptKind } from "@/server/contexts/research-fund/domain/services/research-fund-receipt-kind";
import type { SankeyData } from "@/types/sankey";

export type ResearchFundCategoryMode = "detailed" | "legal";

export interface ResearchFundCategoryView {
  label: string;
  color: string;
  description?: string;
}

export interface ResearchFundExpenseView {
  kind: "grant" | "expense";
  id: string;
  entryId: string;
  date: string;
  month: string;
  description: string;
  amount: number;
  accountKey: string;
  accountLegalLabel: string;
  detailed: ResearchFundCategoryView;
  legal: ResearchFundCategoryView;
  note: string | null;
  splitGroup: string | null;
  groupId: string | null;
  hasReceipt: boolean;
  receiptReady: boolean;
  receiptKind: ResearchFundReceiptKind | null;
}

export interface ResearchFundMonthView {
  month: string;
  granted: number;
  spent: number;
  published: boolean;
}

export interface ResearchFundGroupView {
  id: string;
  title: string;
  description: string;
  amount: number;
  count: number;
  period: { start: string; end: string } | null;
  categories: ResearchFundCategoryView[];
  outcomes: { label: string; url: string | null }[];
}

export interface ResearchFundPoliticianProfileView {
  name: string;
  slug: string;
  nameKana: string | null;
  title: string | null;
  profileUrl: string | null;
  websiteUrl: string | null;
  snsUrls: string[];
  hasPhoto: boolean;
}

export interface ResearchFundPageData {
  politician: ResearchFundPoliticianProfileView;
  years: number[];
  isPublic: boolean;
  financialYear: number;
  asOfDate: string | null;
  grantPeriodLabel: string | null;
  nextUpdateNote: string | null;
  policyComment: string | null;
  dataNote: string;
  kpi: { granted: number; spent: number };
  unused: number;
  sankey: Record<ResearchFundCategoryMode, SankeyData>;
  monthly: ResearchFundMonthView[];
  expenses: ResearchFundExpenseView[];
  groups: ResearchFundGroupView[];
}

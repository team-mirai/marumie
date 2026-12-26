import type { ResearchFundCategoryMode } from "@/server/contexts/research-fund/domain/models/research-fund-page";
import type { PoliticianHouse } from "@/shared/models/politician";
import type { SankeyData } from "@/types/sankey";

export interface ResearchFundHomeYearView {
  financialYear: number;
  asOfDate: string | null;
  grantPeriodLabel: string | null;
  kpi: { granted: number; spent: number };
  sankey: Record<ResearchFundCategoryMode, SankeyData>;
}

export interface ResearchFundHomePoliticianView {
  slug: string;
  name: string;
  nameKana: string | null;
  house: PoliticianHouse | null;
  hasPhoto: boolean;
  years: ResearchFundHomeYearView[];
}

export interface ResearchFundHomeSummaryData {
  financialYear: number;
  politicians: ResearchFundHomePoliticianView[];
}

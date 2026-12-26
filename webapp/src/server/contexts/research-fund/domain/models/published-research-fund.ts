import type { PoliticianHouse } from "@/shared/models/politician";
import type { ResearchFundCategory, ResearchFundRow } from "@/shared/research-fund/aggregation";
import type { ResearchFundLegalCategory } from "@/shared/research-fund/legal-category";

export interface PublishedAccount extends ResearchFundCategory {
  legalCategoryKey: string;
}

export interface PublishedExpense {
  kind: "grant" | "expense";
  id: string;
  entryId: string;
  date: string;
  accountKey: string;
  description: string;
  amount: number;
  note: string | null;
  splitGroup: string | null;
  hasReceipt: boolean;
  receiptReady: boolean;
  receiptMime: string | null;
  legalCategoryOverride?: ResearchFundLegalCategory;
}

export interface PublishedOutcome {
  label: string;
  url: string | null;
}

export interface PublishedExpenditureGroup {
  id: string;
  title: string;
  description: string;
  outcomes: PublishedOutcome[];
  entries: { entryId: string; entryDate: string; amount: number; accountKey: string }[];
}

export interface PublishedPoliticianProfile {
  name: string;
  slug: string;
  nameKana: string | null;
  house: PoliticianHouse | null;
  constituency: string | null;
  profileUrl: string | null;
  websiteUrl: string | null;
  snsUrls: string[];
  hasPhoto: boolean;
}

export interface PublishedResearchFund {
  politician: PublishedPoliticianProfile;
  publishedYears: number[];
  isPublic: boolean;
  financialYear: number;
  asOfDate: string | null;
  nextUpdateNote: string | null;
  policyComment: string | null;
  details: unknown;
  publishedThrough: string | null;
  rows: ResearchFundRow[];
  accounts: Record<string, PublishedAccount>;
  expenses: PublishedExpense[];
  groups: PublishedExpenditureGroup[];
}

export const MASKED_RECEIPT_MIME = "application/pdf";

export interface PublishedReceipt {
  maskedKey: string;
}

export interface PublishedPoliticianResearchFund {
  politician: {
    name: string;
    slug: string;
    nameKana: string | null;
    house: PoliticianHouse | null;
    hasPhoto: boolean;
  };
  asOfDate: string | null;
  publishedThrough: string | null;
  rows: ResearchFundRow[];
  accounts: Record<string, PublishedAccount>;
  expenseCount: number;
}

export interface PublishedResearchFundPageRef {
  slug: string;
  financialYear: number;
}

export const RESEARCH_FUND_SYNC_EXPORT_FORMAT_VERSION = 1;

export interface ResearchFundSyncPoliticianProfile {
  slug: string;
  name: string;
  nameKana: string | null;
  termStart: string;
  displayOrder: number;
  isResearchFundPublic: boolean;
  house: string | null;
  constituency: string | null;
  profileUrl: string | null;
  websiteUrl: string | null;
  snsUrls: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ResearchFundSyncMembership {
  organizationSlug: string;
  startedOn: string;
  endedOn: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ResearchFundSyncPayeeAlias {
  name: string;
  normalizedName: string;
  source: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResearchFundSyncPayee {
  name: string;
  address: string;
  postalCode: string | null;
  invoiceRegistrationNumber: string | null;
  createdAt: string;
  updatedAt: string;
  aliases: ResearchFundSyncPayeeAlias[];
}

export interface ResearchFundSyncPromptVersion {
  version: number;
  body: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface ResearchFundSyncJournalLine {
  side: string;
  accountKey: string;
  amount: string;
}

interface ResearchFundSyncLegalCategoryOverride {
  legalCategoryKey: string;
  reason: string;
  createdAt: string;
  updatedAt: string;
}

interface ResearchFundSyncPayeeRef {
  name: string;
  address: string;
}

interface ResearchFundSyncJournalEntry {
  hash: string;
  entryDate: string;
  description: string;
  status: string;
  source: string;
  splitGroup: string | null;
  note: string | null;
  memo: string | null;
  advancedBy: string | null;
  settledAt: string | null;
  payee: ResearchFundSyncPayeeRef | null;
  payeeLinkSource: string | null;
  payeeLinkConfidence: string | null;
  payeeLinkReason: string | null;
  receiptAbsent: boolean;
  receiptAbsenceReason: string | null;
  fromFundManagementOrg: boolean;
  treatAsOverTenThousand: boolean | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  lines: ResearchFundSyncJournalLine[];
  legalCategoryOverride: ResearchFundSyncLegalCategoryOverride | null;
}

interface ResearchFundSyncGroupOutcome {
  label: string;
  url: string | null;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
}

interface ResearchFundSyncExpenditureGroup {
  title: string;
  description: string;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
  entryHashes: string[];
  outcomes: ResearchFundSyncGroupOutcome[];
}

export interface ResearchFundSyncBook {
  financialYear: number;
  status: string;
  publishedThrough: string | null;
  asOfDate: string | null;
  nextUpdateNote: string | null;
  policyComment: string | null;
  details: unknown;
  allowLegalCategoryOverride: boolean;
  createdAt: string;
  updatedAt: string;
  journalEntries: ResearchFundSyncJournalEntry[];
  expenditureGroups: ResearchFundSyncExpenditureGroup[];
}

export interface ResearchFundSyncPolitician {
  profile: ResearchFundSyncPoliticianProfile;
  memberships: ResearchFundSyncMembership[];
  payees: ResearchFundSyncPayee[];
  prompts: ResearchFundSyncPromptVersion[];
  addressSearchPrompts: ResearchFundSyncPromptVersion[];
  books: ResearchFundSyncBook[];
}

interface ResearchFundSyncCounts {
  memberships: number;
  books: number;
  payees: number;
  payeeAliases: number;
  journalEntries: number;
  journalLines: number;
  legalCategoryOverrides: number;
  expenditureGroups: number;
  groupItems: number;
  groupOutcomes: number;
  prompts: number;
  addressSearchPrompts: number;
}

interface ResearchFundSyncMetaPolitician {
  slug: string;
  counts: ResearchFundSyncCounts;
}

interface ResearchFundSyncMeta {
  formatVersion: number;
  exportedAt: string;
  sourceEnvironment: string;
  latestMigrationName: string | null;
  politicians: ResearchFundSyncMetaPolitician[];
}

export interface ResearchFundSyncExport {
  meta: ResearchFundSyncMeta;
  politicians: ResearchFundSyncPolitician[];
}

export function buildResearchFundSyncExportFilename(exportedAt: Date): string {
  const timestamp = exportedAt.toISOString().replace(/[-:]/g, "").replace(/\..*$/, "");
  return `marumie-research-fund-sync_${timestamp}.json`;
}

export class ResearchFundSyncExportNotFoundError extends Error {}

import type {
  ResearchFundSyncExport,
  ResearchFundSyncMembership,
  ResearchFundSyncPolitician,
} from "@/server/contexts/research-fund/domain/models/research-fund-sync-export";
import { SyncImportValidationError } from "@/server/contexts/shared/domain/models/sync-import-file";

export const RESEARCH_FUND_SYNC_IMPORT_SUPPORTED_FORMAT_VERSIONS: readonly number[] = [1];

export interface ResearchFundSyncImportingCounts {
  books: number;
  payees: number;
  journalEntries: number;
  expenditureGroups: number;
  prompts: number;
  addressSearchPrompts: number;
}

export interface ResearchFundSyncDeletingCounts extends ResearchFundSyncImportingCounts {
  documents: number;
  scanJobs: number;
}

export type ResearchFundSyncImportPlanPolitician =
  | {
      mode: "replace";
      slug: string;
      name: string;
      importing: ResearchFundSyncImportingCounts;
      deleting: ResearchFundSyncDeletingCounts;
    }
  | {
      mode: "create";
      slug: string;
      name: string;
      importing: ResearchFundSyncImportingCounts;
      creatingMembershipCount: number;
      skippedOrganizationSlugs: string[];
    };

export interface ResearchFundSyncImportPlan {
  exportedAt: string;
  sourceEnvironment: string;
  latestMigrationName: string | null;
  politicians: ResearchFundSyncImportPlanPolitician[];
}

export interface ResearchFundSyncImportResultPolitician {
  slug: string;
  mode: "replace" | "create";
  deletedJournalEntryCount: number;
  importedJournalEntryCount: number;
  createdMembershipCount: number;
}

export interface ResearchFundSyncImportResult {
  politicians: ResearchFundSyncImportResultPolitician[];
  cacheInvalidationError: string | null;
}

export function countImportingData(
  politician: ResearchFundSyncPolitician,
): ResearchFundSyncImportingCounts {
  return {
    books: politician.books.length,
    payees: politician.payees.length,
    journalEntries: politician.books.reduce((sum, book) => sum + book.journalEntries.length, 0),
    expenditureGroups: politician.books.reduce(
      (sum, book) => sum + book.expenditureGroups.length,
      0,
    ),
    prompts: politician.prompts.length,
    addressSearchPrompts: politician.addressSearchPrompts.length,
  };
}

function collectMembershipOrganizationSlugs(politician: ResearchFundSyncPolitician): string[] {
  return [...new Set(politician.memberships.map((membership) => membership.organizationSlug))];
}

export type ResearchFundSyncImportDecision<TTarget> =
  | {
      mode: "replace";
      politician: ResearchFundSyncPolitician;
      target: TTarget;
    }
  | {
      mode: "create";
      politician: ResearchFundSyncPolitician;
      memberships: ResearchFundSyncMembership[];
      skippedOrganizationSlugs: string[];
    };

export function decideResearchFundSyncImport<TTarget>(
  file: ResearchFundSyncExport,
  existingTargetBySlug: ReadonlyMap<string, TTarget>,
  existingOrganizationSlugs: ReadonlySet<string>,
): ResearchFundSyncImportDecision<TTarget>[] {
  return file.politicians.map((politician) => {
    const target = existingTargetBySlug.get(politician.profile.slug);
    if (target !== undefined) {
      return { mode: "replace", politician, target };
    }
    return {
      mode: "create",
      politician,
      memberships: politician.memberships.filter((membership) =>
        existingOrganizationSlugs.has(membership.organizationSlug),
      ),
      skippedOrganizationSlugs: collectMembershipOrganizationSlugs(politician).filter(
        (organizationSlug) => !existingOrganizationSlugs.has(organizationSlug),
      ),
    };
  });
}

export function collectResearchFundSyncOrganizationSlugs(file: ResearchFundSyncExport): string[] {
  return [...new Set(file.politicians.flatMap(collectMembershipOrganizationSlugs))];
}

interface ResearchFundSyncMasterKeys {
  accountKeys: string[];
  legalCategoryKeys: string[];
}

export function collectResearchFundSyncMasterKeys(
  file: ResearchFundSyncExport,
): ResearchFundSyncMasterKeys {
  const entries = file.politicians.flatMap((politician) =>
    politician.books.flatMap((book) => book.journalEntries),
  );
  return {
    accountKeys: [
      ...new Set(entries.flatMap((entry) => entry.lines.map((line) => line.accountKey))),
    ],
    legalCategoryKeys: [
      ...new Set(
        entries.flatMap((entry) =>
          entry.legalCategoryOverride ? [entry.legalCategoryOverride.legalCategoryKey] : [],
        ),
      ),
    ],
  };
}

export function assertResearchFundSyncMasterKeysExist(
  required: ResearchFundSyncMasterKeys,
  existing: ResearchFundSyncMasterKeys,
): void {
  const missingAccountKeys = required.accountKeys.filter(
    (key) => !existing.accountKeys.includes(key),
  );
  if (missingAccountKeys.length > 0) {
    throw new SyncImportValidationError(
      `この環境の科目マスタに無い科目があります: ${missingAccountKeys.join(", ")}`,
    );
  }

  const missingLegalCategoryKeys = required.legalCategoryKeys.filter(
    (key) => !existing.legalCategoryKeys.includes(key),
  );
  if (missingLegalCategoryKeys.length > 0) {
    throw new SyncImportValidationError(
      `この環境の科目マスタに無い法定区分があります: ${missingLegalCategoryKeys.join(", ")}`,
    );
  }
}

const CONFIRMATION_SEPARATOR = /[\s,、]+/;

export function matchesResearchFundSyncConfirmation(
  input: string,
  slugs: readonly string[],
): boolean {
  const entered = input
    .split(CONFIRMATION_SEPARATOR)
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
  const expected = new Set(slugs);
  const enteredSet = new Set(entered);

  if (expected.size === 0 || enteredSet.size !== expected.size) return false;
  return [...expected].every((slug) => enteredSet.has(slug));
}

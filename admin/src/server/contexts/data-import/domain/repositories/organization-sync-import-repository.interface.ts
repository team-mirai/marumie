import type { OrganizationSyncExport } from "@/server/contexts/shared/domain/models/organization-sync-export";
import type {
  SyncImportCounterpartKey,
  SyncImportDonorKey,
} from "@/server/contexts/data-import/domain/models/organization-sync-import";

export interface SyncImportTargetOrganization {
  id: string;
  displayName: string;
}

export interface ReplaceOrganizationSyncDataInput {
  politicalOrganizationId: string;
  file: OrganizationSyncExport;
}

export interface ReplaceOrganizationSyncDataResult {
  deletedTransactionCount: number;
  importedTransactionCount: number;
  createdCounterpartCount: number;
  createdDonorCount: number;
  importedBalanceSnapshotCount: number;
  upsertedReportProfileCount: number;
}

export interface IOrganizationSyncImportRepository {
  findOrganizationBySlug(slug: string): Promise<SyncImportTargetOrganization | null>;

  countTransactions(politicalOrganizationId: string): Promise<number>;

  countBalanceSnapshots(politicalOrganizationId: string): Promise<number>;

  findExistingCounterpartKeys(
    keys: SyncImportCounterpartKey[],
  ): Promise<SyncImportCounterpartKey[]>;

  findExistingDonorKeys(keys: SyncImportDonorKey[]): Promise<SyncImportDonorKey[]>;

  replaceOrganizationSyncData(
    input: ReplaceOrganizationSyncDataInput,
  ): Promise<ReplaceOrganizationSyncDataResult>;
}

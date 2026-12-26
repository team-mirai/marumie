import type {
  OrganizationSyncExport,
  SyncExportCounterpart,
  SyncExportDonor,
} from "@/server/contexts/shared/domain/models/organization-sync-export";

export const SYNC_IMPORT_SUPPORTED_FORMAT_VERSIONS: readonly number[] = [1];

export interface SyncImportCounterpartKey {
  name: string;
  address: string | null;
}

export interface SyncImportDonorKey {
  donorType: string;
  name: string;
  address: string | null;
}

export function toCounterpartKey(counterpart: SyncExportCounterpart): SyncImportCounterpartKey {
  return { name: counterpart.name, address: counterpart.address };
}

export function toDonorKey(donor: SyncExportDonor): SyncImportDonorKey {
  return { donorType: donor.donorType, name: donor.name, address: donor.address };
}

export function serializeCounterpartKey(key: SyncImportCounterpartKey): string {
  return JSON.stringify([key.name, key.address]);
}

export function serializeDonorKey(key: SyncImportDonorKey): string {
  return JSON.stringify([key.donorType, key.name, key.address]);
}

export function collectDistinctCounterpartsAndDonors(file: OrganizationSyncExport): {
  counterparts: SyncExportCounterpart[];
  donors: SyncExportDonor[];
} {
  const counterparts = new Map<string, SyncExportCounterpart>();
  const donors = new Map<string, SyncExportDonor>();

  for (const transaction of file.transactions) {
    if (transaction.counterpart) {
      const key = serializeCounterpartKey(toCounterpartKey(transaction.counterpart));
      if (!counterparts.has(key)) counterparts.set(key, transaction.counterpart);
    }
    if (transaction.donor) {
      const key = serializeDonorKey(toDonorKey(transaction.donor));
      if (!donors.has(key)) donors.set(key, transaction.donor);
    }
  }

  return { counterparts: [...counterparts.values()], donors: [...donors.values()] };
}

export interface OrganizationSyncImportPlan {
  organizationSlug: string;
  organizationDisplayName: string;
  exportedAt: string;
  sourceEnvironment: string;
  latestMigrationName: string | null;
  deletingTransactionCount: number;
  importingTransactionCount: number;
  deletingBalanceSnapshotCount: number;
  importingBalanceSnapshotCount: number;
  newCounterpartCount: number;
  newDonorCount: number;
  upsertingReportProfileCount: number;
}

export interface OrganizationSyncImportResult {
  organizationSlug: string;
  cacheInvalidationError: string | null;
  deletedTransactionCount: number;
  importedTransactionCount: number;
  createdCounterpartCount: number;
  createdDonorCount: number;
  importedBalanceSnapshotCount: number;
  upsertedReportProfileCount: number;
}

export class SyncImportOrganizationNotFoundError extends Error {}

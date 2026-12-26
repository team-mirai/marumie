// why: 本番とステージングは別の DB で、ID（BIGSERIAL）が環境間で一致しないので、ファイルには DB の ID を含めず自然キーだけで表す
export const SYNC_EXPORT_FORMAT_VERSION = 1;

export interface SyncExportCounterpart {
  name: string;
  postalCode: string | null;
  address: string | null;
}

export interface SyncExportDonor {
  donorType: string;
  name: string;
  address: string | null;
  occupation: string | null;
}

export interface SyncExportTransaction {
  transactionNo: string;
  transactionDate: string;
  financialYear: number;
  transactionType: string;
  debitAccount: string;
  debitSubAccount: string | null;
  debitDepartment: string | null;
  debitPartner: string | null;
  debitTaxCategory: string | null;
  debitAmount: string;
  creditAccount: string;
  creditSubAccount: string | null;
  creditDepartment: string | null;
  creditPartner: string | null;
  creditTaxCategory: string | null;
  creditAmount: string;
  description: string | null;
  memo: string | null;
  friendlyCategory: string | null;
  categoryKey: string;
  label: string;
  hash: string;
  isGrantExpenditure: boolean;
  createdAt: string;
  updatedAt: string;
  counterpart: SyncExportCounterpart | null;
  donor: SyncExportDonor | null;
}

export interface SyncExportBalanceSnapshot {
  snapshotDate: string;
  balance: string;
  createdAt: string;
  updatedAt: string;
}

export interface SyncExportReportProfile {
  financialYear: number;
  officialName: string | null;
  officialNameKana: string | null;
  officeAddress: string | null;
  officeAddressBuilding: string | null;
  details: unknown;
  createdAt: string;
  updatedAt: string;
}

interface SyncExportCounts {
  transactions: number;
  counterparts: number;
  donors: number;
  balanceSnapshots: number;
  organizationReportProfiles: number;
}

interface SyncExportMeta {
  formatVersion: number;
  exportedAt: string;
  sourceEnvironment: string;
  latestMigrationName: string | null;
  organizationSlug: string;
  counts: SyncExportCounts;
}

export interface OrganizationSyncExport {
  meta: SyncExportMeta;
  transactions: SyncExportTransaction[];
  balanceSnapshots: SyncExportBalanceSnapshot[];
  organizationReportProfiles: SyncExportReportProfile[];
}

// why: slug は Content-Disposition ヘッダーにそのまま載るので、ヘッダーに載せられる文字だけに落とす
export function buildSyncExportFilename(organizationSlug: string, exportedAt: Date): string {
  const timestamp = exportedAt.toISOString().replace(/[-:]/g, "").replace(/\..*$/, "");
  const safeSlug = organizationSlug.replace(/[^A-Za-z0-9._-]/g, "_");
  return `marumie-sync_${safeSlug}_${timestamp}.json`;
}

export class OrganizationSyncExportNotFoundError extends Error {}

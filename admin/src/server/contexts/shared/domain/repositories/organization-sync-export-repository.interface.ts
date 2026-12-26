interface DecimalLike {
  toFixed(decimalPlaces: number): string;
}

interface SyncExportSourceCounterpart {
  name: string;
  postalCode: string | null;
  address: string | null;
}

interface SyncExportSourceDonor {
  donorType: string;
  name: string;
  address: string | null;
  occupation: string | null;
}

interface SyncExportSourceTransaction {
  transactionNo: string;
  transactionDate: Date;
  financialYear: number;
  transactionType: string;
  debitAccount: string;
  debitSubAccount: string | null;
  debitDepartment: string | null;
  debitPartner: string | null;
  debitTaxCategory: string | null;
  debitAmount: DecimalLike;
  creditAccount: string;
  creditSubAccount: string | null;
  creditDepartment: string | null;
  creditPartner: string | null;
  creditTaxCategory: string | null;
  creditAmount: DecimalLike;
  description: string | null;
  memo: string | null;
  friendlyCategory: string | null;
  categoryKey: string;
  label: string;
  hash: string;
  isGrantExpenditure: boolean;
  createdAt: Date;
  updatedAt: Date;
  counterpart: SyncExportSourceCounterpart | null;
  donor: SyncExportSourceDonor | null;
}

interface SyncExportSourceBalanceSnapshot {
  snapshotDate: Date;
  balance: DecimalLike;
  createdAt: Date;
  updatedAt: Date;
}

interface SyncExportSourceReportProfile {
  financialYear: number;
  officialName: string | null;
  officialNameKana: string | null;
  officeAddress: string | null;
  officeAddressBuilding: string | null;
  details: unknown;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrganizationSyncExportSource {
  organizationSlug: string;
  transactions: SyncExportSourceTransaction[];
  balanceSnapshots: SyncExportSourceBalanceSnapshot[];
  organizationReportProfiles: SyncExportSourceReportProfile[];
}

export interface IOrganizationSyncExportRepository {
  findSourceByOrganizationId(
    politicalOrganizationId: string,
  ): Promise<OrganizationSyncExportSource | null>;
}

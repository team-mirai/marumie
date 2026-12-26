export interface IPoliticalFundRecordOwnerRepository {
  findOrganizationIdsByTransactionIds(transactionIds: readonly bigint[]): Promise<string[]>;
  findOrganizationIdByBalanceSnapshotId(balanceSnapshotId: bigint): Promise<string | null>;
  findOrganizationIdByReportProfileId(reportProfileId: bigint): Promise<string | null>;
}

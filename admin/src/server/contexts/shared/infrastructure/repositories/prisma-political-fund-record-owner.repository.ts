import "server-only";
import type { PrismaClient } from "@prisma/client";
import type { IPoliticalFundRecordOwnerRepository } from "@/server/contexts/shared/domain/repositories/political-fund-record-owner-repository.interface";

export class PrismaPoliticalFundRecordOwnerRepository
  implements IPoliticalFundRecordOwnerRepository
{
  constructor(private prisma: PrismaClient) {}

  async findOrganizationIdsByTransactionIds(transactionIds: readonly bigint[]): Promise<string[]> {
    const rows = await this.prisma.transaction.findMany({
      where: { id: { in: [...transactionIds] } },
      distinct: ["politicalOrganizationId"],
      select: { politicalOrganizationId: true },
    });
    return rows.map((row) => String(row.politicalOrganizationId));
  }

  async findOrganizationIdByBalanceSnapshotId(balanceSnapshotId: bigint): Promise<string | null> {
    const row = await this.prisma.balanceSnapshot.findUnique({
      where: { id: balanceSnapshotId },
      select: { politicalOrganizationId: true },
    });
    return row ? String(row.politicalOrganizationId) : null;
  }

  async findOrganizationIdByReportProfileId(reportProfileId: bigint): Promise<string | null> {
    const row = await this.prisma.organizationReportProfile.findUnique({
      where: { id: reportProfileId },
      select: { politicalOrganizationId: true },
    });
    return row ? String(row.politicalOrganizationId) : null;
  }
}

import type { PrismaClient } from '@prisma/client';
import type { Seeder } from './lib/types';

interface BalanceSnapshotData {
  organizationSlug: string;
  snapshotDate: Date;
  balance: number;
}

const data: BalanceSnapshotData[] = [
  {
    organizationSlug: 'sample-party',
    snapshotDate: new Date('2024-12-31'),
    balance: 2_000_000,
  },
  {
    organizationSlug: 'sample-party',
    snapshotDate: new Date('2025-12-30'),
    balance: 3_000_000,
  },
];

export const balanceSnapshotsSeeder: Seeder = {
  name: 'Balance Snapshots',
  async seed(prisma: PrismaClient) {
    for (const item of data) {
      const organization = await prisma.politicalOrganization.findUnique({
        where: { slug: item.organizationSlug },
      });

      if (!organization) {
        console.log(`⚠️  Organization not found: ${item.organizationSlug}`);
        continue;
      }

      const existing = await prisma.balanceSnapshot.findFirst({
        where: {
          politicalOrganizationId: organization.id,
          snapshotDate: item.snapshotDate,
        },
      });

      if (!existing) {
        await prisma.balanceSnapshot.create({
          data: {
            politicalOrganizationId: organization.id,
            snapshotDate: item.snapshotDate,
            balance: item.balance,
          },
        });
        console.log(
          `✅ Created: ${item.organizationSlug} - ${item.snapshotDate.toISOString().split('T')[0]} - ¥${item.balance.toLocaleString()}`
        );
      } else {
        console.log(
          `⏭️  Already exists: ${item.organizationSlug} - ${item.snapshotDate.toISOString().split('T')[0]}`
        );
      }
    }
  },
};

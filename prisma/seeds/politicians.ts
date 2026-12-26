import type { PrismaClient } from '@prisma/client';
import type { Seeder } from './lib/types';

interface PoliticianSeedData {
  name: string;
  slug: string;
  termStart: string;
  displayOrder: number;
  organizationSlug: string | null;
  startedOn?: string;
  isResearchFundPublic?: boolean;
  researchFundComingSoonNote?: string;
}

const data: PoliticianSeedData[] = [
  {
    name: 'サンプル 太郎',
    slug: 'sample-taro',
    termStart: '2025-07-21',
    displayOrder: 1,
    organizationSlug: 'sample-party',
    startedOn: '2025-07-21',
    isResearchFundPublic: true,
  },
  {
    name: 'サンプル 花子',
    slug: 'sample-hanako',
    termStart: '2025-07-21',
    displayOrder: 2,
    organizationSlug: null,
  },
  {
    name: 'サンプル 次郎',
    slug: 'sample-jiro',
    termStart: '2025-07-21',
    displayOrder: 3,
    organizationSlug: 'sample-party',
    startedOn: '2025-07-21',
    isResearchFundPublic: true,
  },
  {
    name: 'サンプル 美咲',
    slug: 'sample-misaki',
    termStart: '2025-07-21',
    displayOrder: 4,
    organizationSlug: 'sample-party',
    startedOn: '2025-07-21',
    isResearchFundPublic: true,
  },
  {
    name: 'サンプル 健太',
    slug: 'sample-kenta',
    termStart: '2025-07-21',
    displayOrder: 5,
    organizationSlug: null,
    researchFundComingSoonNote: 'サンプル 健太議員室は12月中旬を目処に公開予定です。',
  },
  {
    name: 'E2E 議員',
    slug: 'e2e-politician',
    termStart: '2025-07-21',
    displayOrder: 1,
    organizationSlug: 'e2e-test-org',
    startedOn: '2025-07-21',
  },
];

export const politiciansSeeder: Seeder = {
  name: 'Politicians',
  async seed(prisma: PrismaClient) {
    for (const item of data) {
      let politician = await prisma.politician.findUnique({ where: { slug: item.slug } });

      if (!politician) {
        politician = await prisma.politician.create({
          data: {
            name: item.name,
            slug: item.slug,
            termStart: new Date(item.termStart),
            displayOrder: item.displayOrder,
            isResearchFundPublic: item.isResearchFundPublic ?? false,
            researchFundComingSoonNote: item.researchFundComingSoonNote ?? null,
          },
        });
        console.log(`✅ Created: ${item.slug}`);
      } else {
        console.log(`⏭️  Already exists: ${item.slug}`);
      }

      if (!item.organizationSlug) {
        continue;
      }

      const organization = await prisma.politicalOrganization.findUnique({
        where: { slug: item.organizationSlug },
      });
      if (!organization) {
        console.log(`⚠️  Organization not found: ${item.organizationSlug}, skipping membership for ${item.slug}`);
        continue;
      }

      const existingMembership = await prisma.politicianOrgMembership.findFirst({
        where: { politicianId: politician.id, politicalOrganizationId: organization.id, endedOn: null },
      });
      if (!existingMembership) {
        await prisma.politicianOrgMembership.create({
          data: {
            politicianId: politician.id,
            politicalOrganizationId: organization.id,
            startedOn: new Date(item.startedOn ?? item.termStart),
          },
        });
        console.log(`✅ Membership created: ${item.slug} -> ${item.organizationSlug}`);
      } else {
        console.log(`⏭️  Membership already exists: ${item.slug} -> ${item.organizationSlug}`);
      }
    }
  },
};

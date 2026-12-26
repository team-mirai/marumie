import "server-only";
import type { Prisma, PrismaClient } from "@prisma/client";
import {
  buildLegalCategoryCatalog,
  type LegalCategoryCatalog,
  legalCategoryOverrideOf,
  type ResearchFundLegalCategory,
} from "@/shared/research-fund/legal-category";

export const legalCategoryOverrideSelect = {
  select: { legalCategoryKey: true, reason: true },
} satisfies Prisma.ResearchFundLegalCategoryOverrideDefaultArgs;

type OverridableRow = { legalCategoryOverride?: { legalCategoryKey: string } | null };

export async function loadLegalCategoryCatalog(
  prisma: PrismaClient | Prisma.TransactionClient,
  rows: readonly OverridableRow[],
): Promise<LegalCategoryCatalog> {
  if (!rows.some((row) => row.legalCategoryOverride)) return new Map();
  return buildLegalCategoryCatalog(
    await prisma.researchFundAccount.findMany({
      where: { legalCategoryKey: { not: null } },
      select: { legalCategoryKey: true, legalLabel: true },
    }),
  );
}

export function overrideOf(
  row: OverridableRow,
  catalog: LegalCategoryCatalog,
): ResearchFundLegalCategory | null {
  return legalCategoryOverrideOf(row.legalCategoryOverride?.legalCategoryKey, catalog);
}

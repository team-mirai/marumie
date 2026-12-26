import "server-only";

import { unstable_cache } from "next/cache";
import { prisma } from "@/server/contexts/public-finance/infrastructure/prisma";
import { PrismaPoliticalOrganizationRepository } from "@/server/contexts/public-finance/infrastructure/repositories/prisma-political-organization.repository";
import { PrismaMonthlyAggregationRepository } from "@/server/contexts/public-finance/infrastructure/repositories/prisma-monthly-aggregation.repository";
import { PrismaBalanceSheetRepository } from "@/server/contexts/public-finance/infrastructure/repositories/prisma-balance-sheet.repository";
import { GetMonthlyAggregationUsecase } from "@/server/contexts/public-finance/application/usecases/get-monthly-aggregation-usecase";
import { GetBalanceSheetUsecase } from "@/server/contexts/public-finance/application/usecases/get-balance-sheet-usecase";
import { PrismaTransactionRepository } from "@/server/contexts/public-finance/infrastructure/repositories/prisma-transaction.repository";
import { PrismaBalanceSnapshotRepository } from "@/server/contexts/public-finance/infrastructure/repositories/prisma-balance-snapshot.repository";
import { GetMockTransactionPageDataUsecase } from "@/server/contexts/public-finance/application/usecases/get-mock-transaction-page-data-usecase";
import { GetSankeyAggregationUsecase } from "@/server/contexts/public-finance/application/usecases/get-sankey-aggregation-usecase";
import {
  type GetTransactionsBySlugParams,
  GetTransactionsBySlugUsecase,
} from "@/server/contexts/public-finance/application/usecases/get-transactions-by-slug-usecase";
import { CACHE_REVALIDATE_SECONDS } from "@/server/contexts/public-finance/presentation/loaders/constants";

interface TopPageDataParams extends Omit<GetTransactionsBySlugParams, "financialYear"> {
  financialYear: number;
}

export const loadTopPageData = unstable_cache(
  async (params: TopPageDataParams) => {
    if (process.env.USE_MOCK_DATA === "true") {
      const mockUsecase = new GetMockTransactionPageDataUsecase();
      return await mockUsecase.execute(params);
    }

    const transactionRepository = new PrismaTransactionRepository(prisma);
    const politicalOrganizationRepository = new PrismaPoliticalOrganizationRepository(prisma);
    const balanceSnapshotRepository = new PrismaBalanceSnapshotRepository(prisma);
    const monthlyAggregationRepository = new PrismaMonthlyAggregationRepository(prisma);
    const balanceSheetRepository = new PrismaBalanceSheetRepository(prisma);

    const transactionUsecase = new GetTransactionsBySlugUsecase(
      transactionRepository,
      politicalOrganizationRepository,
    );

    const sankeyUsecase = new GetSankeyAggregationUsecase(
      transactionRepository,
      politicalOrganizationRepository,
      balanceSnapshotRepository,
      balanceSheetRepository,
    );

    const balanceSheetUsecase = new GetBalanceSheetUsecase(
      balanceSheetRepository,
      politicalOrganizationRepository,
    );

    const monthlyAggregationUsecase = new GetMonthlyAggregationUsecase(
      monthlyAggregationRepository,
      politicalOrganizationRepository,
    );

    // why: 全部を同時に実行するとデータベースのコネクションプールの上限に当たりうるので、2 段階に分ける
    const [transactionData, monthlyData, balanceSheetData] = await Promise.all([
      transactionUsecase.execute(params),
      monthlyAggregationUsecase.execute({
        slugs: params.slugs,
        financialYear: params.financialYear,
      }),
      balanceSheetUsecase.execute({
        slugs: params.slugs,
        financialYear: params.financialYear,
      }),
    ]);

    const [sankeyPoliticalCategoryData, sankeyFriendlyCategoryData] = await Promise.all([
      sankeyUsecase.execute({
        slugs: params.slugs,
        financialYear: params.financialYear,
        categoryType: "political-category",
      }),
      sankeyUsecase.execute({
        slugs: params.slugs,
        financialYear: params.financialYear,
        categoryType: "friendly-category",
      }),
    ]);

    return {
      transactionData,
      monthlyData: monthlyData.monthlyData,
      political: sankeyPoliticalCategoryData.sankeyData,
      friendly: sankeyFriendlyCategoryData.sankeyData,
      summary: sankeyFriendlyCategoryData.summary,
      balanceSheetData: balanceSheetData.balanceSheetData,
    };
  },
  ["top-page-data"],
  { revalidate: CACHE_REVALIDATE_SECONDS, tags: ["top-page-data"] },
);

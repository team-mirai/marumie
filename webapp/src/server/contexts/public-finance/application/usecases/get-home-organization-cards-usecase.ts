import "server-only";

import type { SankeyData } from "@/server/contexts/shared/domain/models/sankey-data";
import type { FinancialSummary } from "@/server/contexts/public-finance/domain/models/financial-summary";
import { OrganizationKind } from "@/server/contexts/public-finance/domain/models/organization-kind";
import type { IPoliticalOrganizationRepository } from "@/server/contexts/public-finance/domain/repositories/political-organization-repository.interface";
import type { ITransactionRepository } from "@/server/contexts/public-finance/domain/repositories/transaction-repository.interface";
import type { GetSankeyAggregationUsecase } from "@/server/contexts/public-finance/application/usecases/get-sankey-aggregation-usecase";

interface HomeOrganizationCardYear {
  year: number;
  political: SankeyData | null;
  friendly: SankeyData | null;
  summary: FinancialSummary | null;
}

interface HomeOrganizationCard {
  slug: string;
  displayName: string;
  orgName: string | null;
  hasPhoto: boolean;
  years: HomeOrganizationCardYear[];
}

interface GetHomeOrganizationCardsParams {
  years: readonly number[];
  photoStorageAvailable: boolean;
}

interface GetHomeOrganizationCardsResult {
  parties: HomeOrganizationCard[];
  groups: HomeOrganizationCard[];
  lastUpdatedAt: string | null;
}

export class GetHomeOrganizationCardsUsecase {
  constructor(
    private politicalOrganizationRepository: IPoliticalOrganizationRepository,
    private transactionRepository: ITransactionRepository,
    private sankeyAggregationUsecase: GetSankeyAggregationUsecase,
  ) {}

  async execute(params: GetHomeOrganizationCardsParams): Promise<GetHomeOrganizationCardsResult> {
    const [organizations, lastUpdatedAt] = await Promise.all([
      this.politicalOrganizationRepository.findAll(),
      this.transactionRepository.getLastUpdatedAt(),
    ]);
    const typeCodesById = await this.politicalOrganizationRepository.findTypeCodesByIds(
      organizations.map((org) => org.id),
    );

    const parties: HomeOrganizationCard[] = [];
    const groups: HomeOrganizationCard[] = [];
    // why: データベースのコネクションプールの上限に当たらないよう、団体・年ごとに順に集計する
    for (const org of organizations) {
      const years: HomeOrganizationCardYear[] = [];
      for (const year of params.years) {
        const [political, friendly] = await Promise.all([
          this.loadSankey(org.slug, year, "political-category"),
          this.loadSankey(org.slug, year, "friendly-category"),
        ]);
        years.push({
          year,
          political: political?.sankeyData ?? null,
          friendly: friendly?.sankeyData ?? null,
          summary: friendly?.summary ?? null,
        });
      }

      const card: HomeOrganizationCard = {
        slug: org.slug,
        displayName: org.displayName,
        orgName: org.orgName,
        hasPhoto: params.photoStorageAvailable && org.photoPath !== null,
        years,
      };
      const kind = OrganizationKind.fromTypeCodes(typeCodesById.get(org.id) ?? []);
      (kind === "party" ? parties : groups).push(card);
    }

    return { parties, groups, lastUpdatedAt: lastUpdatedAt?.toISOString() ?? null };
  }

  private async loadSankey(
    slug: string,
    financialYear: number,
    categoryType: "political-category" | "friendly-category",
  ): Promise<{ sankeyData: SankeyData; summary: FinancialSummary } | null> {
    try {
      return await this.sankeyAggregationUsecase.execute({
        slugs: [slug],
        financialYear,
        categoryType,
      });
    } catch (error) {
      console.error(`Failed to load sankey data (${slug}, ${financialYear}):`, error);
      return null;
    }
  }
}

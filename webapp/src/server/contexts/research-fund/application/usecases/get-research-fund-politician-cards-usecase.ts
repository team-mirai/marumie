import "server-only";
import type { ResearchFundPoliticianCard } from "@/server/contexts/research-fund/domain/models/research-fund-politician-list";
import { ResearchFundPublication } from "@/server/contexts/research-fund/domain/models/research-fund-publication";
import type { ResearchFundRepository } from "@/server/contexts/research-fund/domain/repositories/research-fund-repository.interface";
import { sortPoliticiansByKana } from "@/server/contexts/research-fund/domain/models/politician-order";
import { buildPoliticianTitle } from "@/server/contexts/research-fund/domain/services/politician-title";

export interface GetResearchFundPoliticianCardsParams {
  financialYear: number;
}

export class GetResearchFundPoliticianCardsUsecase {
  constructor(private repository: ResearchFundRepository) {}

  async execute(
    params: GetResearchFundPoliticianCardsParams,
  ): Promise<ResearchFundPoliticianCard[]> {
    const [politicians, comingSoon] = await Promise.all([
      this.repository.findPoliticians(params.financialYear),
      this.repository.findComingSoonPoliticians(),
    ]);
    const published = sortPoliticiansByKana(
      politicians.filter((source) =>
        ResearchFundPublication.isPublishedYear(source.publishedMonths),
      ),
    ).map(
      (source): ResearchFundPoliticianCard => ({
        slug: source.slug,
        name: source.name,
        title: buildPoliticianTitle(source),
        hasPhoto: source.hasPhoto,
        comingSoon: false,
      }),
    );
    return [
      ...published,
      ...ResearchFundPublication.excludePublished(sortPoliticiansByKana(comingSoon), published).map(
        (politician): ResearchFundPoliticianCard => ({
          slug: politician.slug,
          name: politician.name,
          title: null,
          hasPhoto: politician.hasPhoto,
          comingSoon: true,
        }),
      ),
    ];
  }
}

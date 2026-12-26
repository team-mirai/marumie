import "server-only";
import type {
  ResearchFundPoliticianEntry,
  ResearchFundPoliticianSource,
} from "@/server/contexts/research-fund/domain/models/research-fund-politician-list";
import { ResearchFundPublication } from "@/server/contexts/research-fund/domain/models/research-fund-publication";
import type { ResearchFundRepository } from "@/server/contexts/research-fund/domain/repositories/research-fund-repository.interface";
import { sortPoliticiansByKana } from "@/server/contexts/research-fund/domain/models/politician-order";
import { buildCoverageLabel } from "@/server/contexts/research-fund/domain/services/research-fund-coverage";

export interface GetResearchFundPoliticiansParams {
  financialYear: number;
}

export class GetResearchFundPoliticiansUsecase {
  constructor(private repository: ResearchFundRepository) {}

  async execute(params: GetResearchFundPoliticiansParams): Promise<ResearchFundPoliticianEntry[]> {
    const politicians = await this.repository.findPoliticians(params.financialYear);
    return sortPoliticiansByKana(
      politicians.filter((source) =>
        ResearchFundPublication.isPublishedYear(source.publishedMonths),
      ),
    ).map(toEntry);
  }
}

function toEntry(source: ResearchFundPoliticianSource): ResearchFundPoliticianEntry {
  return {
    slug: source.slug,
    name: source.name,
    nameKana: source.nameKana,
    statusLabel: buildCoverageLabel([
      { months: source.publishedMonths, publishedThrough: source.publishedThrough },
    ]),
    hasPhoto: source.hasPhoto,
  };
}

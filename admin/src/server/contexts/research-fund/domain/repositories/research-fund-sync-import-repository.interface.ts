import type { ResearchFundSyncExport } from "@/server/contexts/research-fund/domain/models/research-fund-sync-export";
import type {
  ResearchFundSyncDeletingCounts,
  ResearchFundSyncImportResultPolitician,
} from "@/server/contexts/research-fund/domain/models/research-fund-sync-import";

export interface ResearchFundSyncTargetPolitician {
  id: string;
  slug: string;
  name: string;
}

export interface IResearchFundSyncImportRepository {
  findPoliticiansBySlugs(slugs: string[]): Promise<ResearchFundSyncTargetPolitician[]>;

  countPoliticianData(politicianId: string): Promise<ResearchFundSyncDeletingCounts>;

  findExistingOrganizationSlugs(slugs: string[]): Promise<string[]>;

  findExistingAccountKeys(keys: string[]): Promise<string[]>;

  findExistingLegalCategoryKeys(keys: string[]): Promise<string[]>;

  replaceResearchFundSyncData(
    file: ResearchFundSyncExport,
  ): Promise<ResearchFundSyncImportResultPolitician[]>;
}

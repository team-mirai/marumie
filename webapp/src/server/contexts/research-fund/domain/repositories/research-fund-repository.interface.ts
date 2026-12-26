import type {
  PublishedPoliticianProfile,
  PublishedPoliticianResearchFund,
  PublishedReceipt,
  PublishedResearchFund,
  PublishedResearchFundPageRef,
} from "@/server/contexts/research-fund/domain/models/published-research-fund";
import type {
  ResearchFundComingSoonPolitician,
  ResearchFundPoliticianSource,
} from "@/server/contexts/research-fund/domain/models/research-fund-politician-list";

export interface ResearchFundRepository {
  findPublished(slug: string, financialYear: number): Promise<PublishedResearchFund | null>;

  findPublishedForHome(financialYear: number): Promise<PublishedPoliticianResearchFund[]>;

  findPoliticians(financialYear: number): Promise<ResearchFundPoliticianSource[]>;

  findComingSoonPoliticians(): Promise<ResearchFundComingSoonPolitician[]>;

  findComingSoonProfile(
    slug: string,
  ): Promise<{ politician: PublishedPoliticianProfile; note: string | null } | null>;

  findPublishedPageRefs(): Promise<PublishedResearchFundPageRef[]>;

  findPublishedReceipt(entryId: string): Promise<PublishedReceipt | null>;
}

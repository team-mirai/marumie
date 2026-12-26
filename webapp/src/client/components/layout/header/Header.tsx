import "server-only";
import HeaderClient from "@/client/components/layout/header/HeaderClient";
import { loadOrganizations } from "@/server/contexts/public-finance/presentation/loaders/load-organizations";
import { PublishedFiscalYears } from "@/server/contexts/public-finance/domain/models/published-fiscal-years";
import type { ResearchFundPoliticianEntry } from "@/server/contexts/research-fund/domain/models/research-fund-politician-list";
import { loadResearchFundComingSoonPoliticians } from "@/server/contexts/research-fund/presentation/loaders/load-research-fund-coming-soon-politicians";
import { loadResearchFundPoliticians } from "@/server/contexts/research-fund/presentation/loaders/load-research-fund-politicians";

export default async function Header() {
  const [organizationsData, politicianLists, comingSoonPoliticians] = await Promise.all([
    loadOrganizations(),
    Promise.all(
      PublishedFiscalYears.all.map((financialYear) =>
        // why: CI のビルド時など、DB に届かない環境でも描画される
        loadResearchFundPoliticians({ financialYear }).catch((error) => {
          console.error("loadResearchFundPoliticians error:", error);
          return [] as ResearchFundPoliticianEntry[];
        }),
      ),
    ),
    loadResearchFundComingSoonPoliticians(),
  ]);

  const politiciansByYear: Record<number, ResearchFundPoliticianEntry[]> = Object.fromEntries(
    PublishedFiscalYears.all.map((year, index) => [year, politicianLists[index]]),
  );

  return (
    <HeaderClient
      organizations={organizationsData}
      politiciansByYear={politiciansByYear}
      comingSoonPoliticians={comingSoonPoliticians}
    />
  );
}

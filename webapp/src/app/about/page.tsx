import "server-only";
import type { Metadata } from "next";
import AboutAimSection from "@/client/components/about/AboutAimSection";
import AboutFeaturesSection from "@/client/components/about/AboutFeaturesSection";
import AboutHeroSection from "@/client/components/about/AboutHeroSection";
import AboutResearchFundSection from "@/client/components/about/AboutResearchFundSection";
import SiteBottomBlock from "@/client/components/common/SiteBottomBlock";
import Breadcrumbs from "@/client/components/layout/Breadcrumbs";
import MainColumn from "@/client/components/layout/MainColumn";
import RevealOnScroll from "@/client/components/layout/RevealOnScroll";
import { buildAboutPublishedSummary } from "@/client/lib/about-published";
import { formatAsOfDate } from "@/client/lib/format-date";
import { ABOUT_HREF } from "@/client/lib/header-navigation";
import { PublishedFiscalYears } from "@/server/contexts/public-finance/domain/models/published-fiscal-years";
import { loadHomePageData } from "@/server/contexts/public-finance/presentation/loaders/load-home-page-data";
import type { ResearchFundPoliticianEntry } from "@/server/contexts/research-fund/domain/models/research-fund-politician-list";
import { loadResearchFundPoliticians } from "@/server/contexts/research-fund/presentation/loaders/load-research-fund-politicians";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "まる見え政治資金とは",
};

export default async function AboutPage() {
  const [homeData, politicianLists] = await Promise.all([
    // why: next build はこのページを静的に生成し、CI のビルドは DB に届かない
    loadHomePageData(PublishedFiscalYears.all).catch((error) => {
      console.error("loadHomePageData error:", error);
      return null;
    }),
    Promise.all(
      PublishedFiscalYears.all.map((financialYear) =>
        loadResearchFundPoliticians({ financialYear }).catch((error) => {
          console.error("loadResearchFundPoliticians error:", error);
          return [] as ResearchFundPoliticianEntry[];
        }),
      ),
    ),
  ]);

  const parties = homeData?.parties ?? [];
  const summary = buildAboutPublishedSummary(
    parties,
    homeData?.groups ?? [],
    Object.fromEntries(
      PublishedFiscalYears.all.map((year, index) => [year, politicianLists[index]]),
    ),
  );
  const partyHref =
    parties.length > 0
      ? `/o/${encodeURIComponent(parties[0].slug)}/${PublishedFiscalYears.defaultYear}`
      : null;

  return (
    <MainColumn spacing="compact">
      <div className="flex flex-col gap-5">
        <Breadcrumbs current="まる見え政治資金とは" />
        <div className="flex flex-col gap-5 min-[641px]:gap-7">
          <AboutHeroSection summary={summary} asOf={formatAsOfDate(new Date())} />
          <AboutFeaturesSection />
          <AboutAimSection partyHref={partyHref} />
          <AboutResearchFundSection />
          <SiteBottomBlock band={null} currentHref={ABOUT_HREF} />
        </div>
      </div>
      <Breadcrumbs current="まる見え政治資金とは" position="bottom" />
      <RevealOnScroll />
    </MainColumn>
  );
}

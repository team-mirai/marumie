import "server-only";
import SiteBottomBlock from "@/client/components/common/SiteBottomBlock";
import ResearchFundSurveyCard from "@/client/components/common/ResearchFundSurveyCard";
import HomeOrganizationCard from "@/client/components/home/HomeOrganizationCard";
import HomeResearchFundSection from "@/client/components/home/HomeResearchFundSection";
import HomeSectionHeading from "@/client/components/home/HomeSectionHeading";
import OrganizationAvatar from "@/client/components/home/OrganizationAvatar";
import MainColumn from "@/client/components/layout/MainColumn";
import RevealOnScroll from "@/client/components/layout/RevealOnScroll";
import { formatUpdatedAt } from "@/client/lib/format-date";
import { loadHomePageData } from "@/server/contexts/public-finance/presentation/loaders/load-home-page-data";
import { PublishedFiscalYears } from "@/server/contexts/public-finance/domain/models/published-fiscal-years";
import { loadResearchFundComingSoonPoliticians } from "@/server/contexts/research-fund/presentation/loaders/load-research-fund-coming-soon-politicians";
import { loadResearchFundHomeSummary } from "@/server/contexts/research-fund/presentation/loaders/load-research-fund-home-summary";

export const revalidate = 300;

export default async function HomePage() {
  const data = await loadHomePageData(PublishedFiscalYears.all).catch((error) => {
    console.error("loadHomePageData error:", error);
    return null;
  });
  const updatedAt = formatUpdatedAt(data?.lastUpdatedAt ?? null);
  const [researchFund, comingSoonPoliticians] = await Promise.all([
    loadResearchFundHomeSummary({
      financialYear: PublishedFiscalYears.defaultYear,
      years: PublishedFiscalYears.all,
    }).catch((error) => {
      console.error("loadResearchFundHomeSummary error:", error);
      return null;
    }),
    loadResearchFundComingSoonPoliticians(),
  ]);

  return (
    <MainColumn spacing="home" width="wide">
      <h1 className="sr-only">みらいまる見え政治資金</h1>
      {data && data.parties.length > 0 && (
        <section
          id="home-party"
          aria-label="政党の収支"
          className="flex flex-col gap-8 pb-[clamp(8px,1.5vw,16px)]"
        >
          {data.parties.map((party) => (
            <HomeOrganizationCard
              key={party.slug}
              tone="party"
              slug={party.slug}
              name={party.displayName}
              title={`${party.displayName}の収支`}
              avatar={
                <OrganizationAvatar
                  slug={party.slug}
                  alt={`${party.displayName}の代表者の写真`}
                  hasPhoto={party.hasPhoto}
                />
              }
              updatedAt={updatedAt}
              years={party.years}
              defaultYear={PublishedFiscalYears.defaultYear}
            />
          ))}
        </section>
      )}
      {researchFund && (
        <HomeResearchFundSection data={researchFund} comingSoon={comingSoonPoliticians} />
      )}
      <ResearchFundSurveyCard
        headingId="home-survey-heading"
        layout="home"
        className="-mt-[9px] pb-7 pt-[clamp(8px,1.5vw,16px)] min-[641px]:-mt-8 min-[641px]:pb-[clamp(8px,1.5vw,16px)]"
      />
      {data && data.groups.length > 0 && (
        <section
          id="home-groups"
          aria-labelledby="home-groups-heading"
          className="-mt-[13px] flex flex-col gap-[clamp(28px,3.4vw,44px)] py-[clamp(8px,1.5vw,16px)] min-[641px]:-mt-4"
        >
          <HomeSectionHeading
            id="home-groups-heading"
            title="議員の政治団体"
            description="議員の政治団体はどこからお金を得て何に使っているか"
          />
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,420px),1fr))] gap-8 min-[641px]:gap-3">
            {data.groups.map((group, index) => (
              <HomeOrganizationCard
                key={group.slug}
                tone="group"
                slug={group.slug}
                name={group.displayName}
                subtitle={group.orgName ?? undefined}
                avatar={
                  <OrganizationAvatar
                    slug={group.slug}
                    alt={`${group.displayName}の代表者の写真`}
                    hasPhoto={group.hasPhoto}
                  />
                }
                updatedAt={updatedAt}
                years={group.years}
                defaultYear={PublishedFiscalYears.defaultYear}
                amountSize={data.groups.length > 1 ? "compact" : "default"}
                headingLevel="h3"
                revealDelaySeconds={index * 0.08}
              />
            ))}
          </div>
        </section>
      )}
      <SiteBottomBlock layout="home" notesVariant="home" />
      <RevealOnScroll />
    </MainColumn>
  );
}

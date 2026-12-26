import "server-only";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import GradientMessageCard from "@/client/components/common/GradientMessageCard";
import ResearchFundSurveyCard from "@/client/components/common/ResearchFundSurveyCard";
import Breadcrumbs from "@/client/components/layout/Breadcrumbs";
import MainColumn from "@/client/components/layout/MainColumn";
import RevealOnScroll from "@/client/components/layout/RevealOnScroll";
import OtherPoliticiansSection from "@/client/components/research-fund/OtherPoliticiansSection";
import PoliticianHeadingCard from "@/client/components/research-fund/PoliticianHeadingCard";
import ResearchFundComingSoonSection from "@/client/components/research-fund/ResearchFundComingSoonSection";
import ResearchFundBottomBlock from "@/client/components/research-fund/ResearchFundBottomBlock";
import { ResearchFundCrossLinkProvider } from "@/client/components/research-fund/ResearchFundCrossLink";
import ResearchFundExpensesSection from "@/client/components/research-fund/ResearchFundExpensesSection";
import ResearchFundFlowSection from "@/client/components/research-fund/ResearchFundFlowSection";
import ResearchFundHighlightsSection from "@/client/components/research-fund/ResearchFundHighlightsSection";
import ResearchFundMonthlySection from "@/client/components/research-fund/ResearchFundMonthlySection";
import { formatUpdatedAt } from "@/client/lib/format-date";
import { shareMetadata } from "@/app/site-metadata";
import {
  buildPoliticianNav,
  mergeNavMembersAcrossYears,
  politicianPageHref,
} from "@/client/lib/politician-nav";
import { politicianPhotoUrl } from "@/client/lib/politician-photo-url";
import { PublishedFiscalYears } from "@/server/contexts/public-finance/domain/models/published-fiscal-years";
import type {
  ResearchFundComingSoonPage,
  ResearchFundPoliticianCard,
} from "@/server/contexts/research-fund/domain/models/research-fund-politician-list";
import { loadResearchFundComingSoonPageByPath } from "@/server/contexts/research-fund/presentation/loaders/load-research-fund-coming-soon-page";
import { loadResearchFundPoliticianCards } from "@/server/contexts/research-fund/presentation/loaders/load-research-fund-politician-cards";
import { loadResearchFundPageByPath } from "@/server/contexts/research-fund/presentation/loaders/load-research-fund-page-by-path";

export const revalidate = 300;

interface PoliticianPageProps {
  params: Promise<{ slug: string; year: string }>;
}

function parseYear(year: string): number | null {
  return /^\d{4}$/.test(year) ? Number(year) : null;
}

async function loadNavMembers(financialYear: number) {
  const years = [...new Set<number>([financialYear, ...PublishedFiscalYears.all])];
  const listsByYear = await Promise.all(
    years.map(async (year) => ({
      financialYear: year,
      members: await loadResearchFundPoliticianCards({ financialYear: year }).catch((error) => {
        console.error("loadResearchFundPoliticianCards error:", error);
        return [] as ResearchFundPoliticianCard[];
      }),
    })),
  );
  return mergeNavMembersAcrossYears(financialYear, listsByYear).map((card) => ({
    ...card,
    href: politicianPageHref(card.slug, card.financialYear),
    photoUrl: card.hasPhoto ? politicianPhotoUrl(card.slug) : null,
  }));
}

export async function generateMetadata({ params }: PoliticianPageProps): Promise<Metadata> {
  const { slug, year } = await params;
  const financialYear = parseYear(year);
  const page = financialYear
    ? await loadResearchFundPageByPath({ pathSlug: slug, financialYear })
    : null;
  if (!page) {
    const comingSoon = financialYear ? await loadResearchFundComingSoonPageByPath(slug) : null;
    if (comingSoon) {
      return { title: `${comingSoon.politician.name}の調研費`, robots: { index: false } };
    }
    return {};
  }
  const title = `${page.data.politician.name}の調研費`;

  return {
    title,
    ...shareMetadata({
      url: `/p/${encodeURIComponent(slug)}/${year}/og-image`,
      alt: `${title}（${year}年）`,
    }),
    ...(page.isPreview && { robots: { index: false } }),
  };
}

export default async function PoliticianPage({ params }: PoliticianPageProps) {
  const { slug, year } = await params;
  const financialYear = parseYear(year);
  const page = financialYear
    ? await loadResearchFundPageByPath({ pathSlug: slug, financialYear })
    : null;
  if (!page) {
    const comingSoon = financialYear ? await loadResearchFundComingSoonPageByPath(slug) : null;
    if (!financialYear || !comingSoon) notFound();
    return <ComingSoonPoliticianPage page={comingSoon} financialYear={financialYear} />;
  }
  const { data, pathSlug } = page;
  const photoUrl = data.politician.hasPhoto ? politicianPhotoUrl(pathSlug) : null;

  const updatedAt = formatUpdatedAt(data.asOfDate ?? null);
  const hasHighlights = data.policyComment !== null || data.groups.length > 0;
  const eyebrow = `${data.politician.name}の調研費・${data.financialYear}年`;
  const pageTitle = `${data.politician.name}の調研費`;
  const breadcrumbLabel = `${pageTitle}・${data.financialYear}年`;

  const nav = buildPoliticianNav(await loadNavMembers(data.financialYear), data.politician.slug);

  return (
    <MainColumn spacing="compact">
      <div className="flex flex-col gap-5">
        <Breadcrumbs current={breadcrumbLabel} />
        <h1 className="sr-only">{pageTitle}</h1>
        <PoliticianHeadingCard
          politician={data.politician}
          photoUrl={photoUrl}
          years={data.years.map((year) => ({ year, href: politicianPageHref(pathSlug, year) }))}
          currentYear={data.financialYear}
          periodLabel={data.grantPeriodLabel}
          nav={nav}
        />
      </div>
      <ResearchFundFlowSection data={data} eyebrow={eyebrow} updatedAt={updatedAt} />
      <ResearchFundCrossLinkProvider>
        {hasHighlights && (
          <ResearchFundHighlightsSection
            data={data}
            photoUrl={photoUrl}
            eyebrow={eyebrow}
            updatedAt={updatedAt}
          />
        )}
        <GradientMessageCard title="調研費もまるごと公開。意味ある使い方か、検証できるように👀">
          議員一人ひとりに支給される調研費の原資は、大切な税金。だから使わせていただいた分は1件ずつ公開し、その使用方針や主要な用途もわかりやすく伝えていくことが重要だと考えています。
        </GradientMessageCard>
        <ResearchFundMonthlySection data={data} eyebrow={eyebrow} updatedAt={updatedAt} />
        <ResearchFundExpensesSection
          data={data}
          pathSlug={pathSlug}
          eyebrow={eyebrow}
          updatedAt={updatedAt}
        />
      </ResearchFundCrossLinkProvider>
      <ResearchFundSurveyCard headingId="politician-survey-heading" />
      {nav && <OtherPoliticiansSection politicians={nav.others} />}
      <ResearchFundBottomBlock dataNote={data.dataNote} notesVariant="member" />
      <Breadcrumbs current={breadcrumbLabel} position="bottom" />
      <RevealOnScroll />
    </MainColumn>
  );
}

async function ComingSoonPoliticianPage({
  page,
  financialYear,
}: {
  page: ResearchFundComingSoonPage;
  financialYear: number;
}) {
  const { politician } = page;
  const photoUrl = politician.hasPhoto ? politicianPhotoUrl(politician.slug) : null;
  const pageTitle = `${politician.name}の調研費`;
  const breadcrumbLabel = `${pageTitle}・${financialYear}年`;
  const nav = buildPoliticianNav(await loadNavMembers(financialYear), politician.slug);

  return (
    <MainColumn spacing="compact">
      <div className="flex flex-col gap-5">
        <Breadcrumbs current={breadcrumbLabel} />
        <h1 className="sr-only">{pageTitle}</h1>
        <PoliticianHeadingCard
          politician={politician}
          photoUrl={photoUrl}
          years={[
            { year: financialYear, href: politicianPageHref(politician.slug, financialYear) },
          ]}
          currentYear={financialYear}
          periodLabel={null}
          nav={nav}
          comingSoon
        />
      </div>
      <ResearchFundComingSoonSection
        eyebrow={`${politician.name}の調研費・${financialYear}年`}
        note={page.note}
      />
      <ResearchFundSurveyCard headingId="politician-survey-heading" />
      {nav && <OtherPoliticiansSection politicians={nav.others} />}
      <ResearchFundBottomBlock dataNote={page.dataNote} notesVariant="member" />
      <Breadcrumbs current={breadcrumbLabel} position="bottom" />
      <RevealOnScroll />
    </MainColumn>
  );
}

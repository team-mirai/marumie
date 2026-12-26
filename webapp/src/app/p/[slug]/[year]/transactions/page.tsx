import "server-only";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import TransparencySection from "@/client/components/common/TransparencySection";
import Breadcrumbs from "@/client/components/layout/Breadcrumbs";
import MainColumn from "@/client/components/layout/MainColumn";
import RevealOnScroll from "@/client/components/layout/RevealOnScroll";
import SectionCard from "@/client/components/layout/SectionCard";
import ResearchFundBottomBlock from "@/client/components/research-fund/ResearchFundBottomBlock";
import ResearchFundTransactionsTable from "@/client/components/research-fund/ResearchFundTransactionsTable";
import { formatUpdatedAt } from "@/client/lib/format-date";
import { parseResearchFundTransactionsQuery } from "@/client/lib/research-fund-transactions";
import { loadResearchFundPageByPath } from "@/server/contexts/research-fund/presentation/loaders/load-research-fund-page-by-path";

export const revalidate = 300;

interface PoliticianTransactionsPageProps {
  params: Promise<{ slug: string; year: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

function parseYear(year: string): number | null {
  return /^\d{4}$/.test(year) ? Number(year) : null;
}

export async function generateMetadata({
  params,
}: PoliticianTransactionsPageProps): Promise<Metadata> {
  const { slug, year } = await params;
  const financialYear = parseYear(year);
  const page = financialYear
    ? await loadResearchFundPageByPath({ pathSlug: slug, financialYear })
    : null;
  const data = page?.data;

  return {
    ...(data && { title: `${data.politician.name}の調研費のすべての出入金` }),
    ...(page?.isPreview && { robots: { index: false } }),
  };
}

export default async function PoliticianTransactionsPage({
  params,
  searchParams,
}: PoliticianTransactionsPageProps) {
  const { slug, year } = await params;
  const financialYear = parseYear(year);
  const page = financialYear
    ? await loadResearchFundPageByPath({ pathSlug: slug, financialYear })
    : null;
  if (!page) notFound();
  const { data, pathSlug } = page;

  const query = parseResearchFundTransactionsQuery(await searchParams);

  const updatedAt = formatUpdatedAt(data.asOfDate ?? null);

  const parentLabel = `${data.politician.name}の調研費・${data.financialYear}年`;
  const parent = {
    label: parentLabel,
    href: `/p/${encodeURIComponent(pathSlug)}/${data.financialYear}`,
  };

  return (
    <MainColumn spacing="compact">
      <div className="flex flex-col gap-5">
        <Breadcrumbs parent={parent} current="すべての出入金" />
        <SectionCard
          id="transactions"
          iconSrc="/icons/icon-cashback.svg"
          iconLabel="Cash move icon"
          eyebrow={parentLabel}
          title="すべての出入金"
          updatedAt={updatedAt}
          headingLevel="h1"
        >
          <ResearchFundTransactionsTable
            pathSlug={pathSlug}
            financialYear={data.financialYear}
            expenses={data.expenses}
            query={query}
          />
        </SectionCard>
      </div>
      <ResearchFundBottomBlock
        dataNote={data.dataNote}
        band={<TransparencySection variant="transactions" />}
      />
      <Breadcrumbs parent={parent} current="すべての出入金" position="bottom" />
      <RevealOnScroll />
    </MainColumn>
  );
}

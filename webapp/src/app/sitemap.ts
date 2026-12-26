import type { MetadataRoute } from "next";
import { loadOrganizations } from "@/server/contexts/public-finance/presentation/loaders/load-organizations";
import { PublishedFiscalYears } from "@/server/contexts/public-finance/domain/models/published-fiscal-years";
import { loadPublishedResearchFundPages } from "@/server/contexts/research-fund/presentation/loaders/load-published-research-fund-pages";

export const dynamic = "force-static";

// why: Next.js は segment config を静的に解析するので、定数を import できない。
// 指定しないと、デプロイ時かタグの無効化のときにしか作り直されない
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.WEBAPP_URL || "https://marumie.team-mir.ai";

  const [{ organizations }, researchFundPages] = await Promise.all([
    loadOrganizations(),
    loadPublishedResearchFundPages(),
  ]);

  const sitemap: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${baseUrl}/about`,
      changeFrequency: "monthly",
      priority: 0.5,
    },
  ];

  organizations.forEach((org) => {
    PublishedFiscalYears.all.forEach((year) => {
      sitemap.push({
        url: `${baseUrl}/o/${org.slug}/${year}`,
        changeFrequency: "weekly",
        priority: 0.9,
      });

      sitemap.push({
        url: `${baseUrl}/o/${org.slug}/${year}/transactions`,
        changeFrequency: "weekly",
        priority: 0.8,
      });
    });
  });

  researchFundPages.forEach(({ slug, financialYear }) => {
    const pagePath = `${baseUrl}/p/${encodeURIComponent(slug)}/${financialYear}`;
    sitemap.push({
      url: pagePath,
      changeFrequency: "weekly",
      priority: 0.9,
    });
    sitemap.push({
      url: `${pagePath}/transactions`,
      changeFrequency: "weekly",
      priority: 0.8,
    });
  });

  return sitemap;
}

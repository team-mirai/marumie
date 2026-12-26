import "server-only";
import { PublishedFiscalYears } from "@/server/contexts/public-finance/domain/models/published-fiscal-years";
import { loadOrganizationOgImageData } from "@/server/contexts/public-finance/presentation/loaders/load-organization-og-image-data";
import {
  ogPhotoDataUri,
  renderFinanceOgImage,
  topOgImageResponse,
} from "@/app/_og-image/render-finance-og-image";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string; year: string }> },
) {
  const { slug, year } = await params;
  const financialYear = Number(year);
  if (!PublishedFiscalYears.includes(financialYear)) return await topOgImageResponse();

  try {
    const data = await loadOrganizationOgImageData(slug, financialYear);
    if (!data) return await topOgImageResponse();
    const isParty = data.kind === "party";
    const photo = data.photo ? await ogPhotoDataUri(data.photo) : null;
    const image = await renderFinanceOgImage({
      key: `o/${slug}/${financialYear}`,
      variant: isParty ? "party" : "group",
      face: isParty ? { kind: "logo" } : photo ? { kind: "photo", src: photo } : { kind: "person" },
      title: isParty ? `${data.displayName}の収支` : data.displayName,
      sankey: data.friendly,
      totals: { in: data.summary.income, out: data.summary.expense },
    });
    return image ?? (await topOgImageResponse());
  } catch (error) {
    console.error("og-image error:", error);
    return await topOgImageResponse();
  }
}

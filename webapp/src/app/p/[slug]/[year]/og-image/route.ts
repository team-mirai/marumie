import "server-only";
import { loadResearchFundOgImageData } from "@/server/contexts/research-fund/presentation/loaders/load-research-fund-og-image-data";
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
  if (!/^\d{4}$/.test(year)) return await topOgImageResponse();
  const financialYear = Number(year);

  try {
    const data = await loadResearchFundOgImageData(slug, financialYear);
    if (!data) return await topOgImageResponse();
    const photo = data.photo ? await ogPhotoDataUri(data.photo) : null;
    const image = await renderFinanceOgImage({
      key: `p/${data.slug}/${financialYear}`,
      variant: "member",
      face: photo ? { kind: "photo", src: photo } : { kind: "person" },
      title: `${data.name}の調研費`,
      sankey: data.sankey,
      totals: data.totals,
    });
    return image ?? (await topOgImageResponse());
  } catch (error) {
    console.error("og-image error:", error);
    return await topOgImageResponse();
  }
}

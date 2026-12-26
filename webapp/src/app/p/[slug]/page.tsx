import "server-only";
import { redirect } from "next/navigation";
import { PublishedFiscalYears } from "@/server/contexts/public-finance/domain/models/published-fiscal-years";

export default async function PoliticianYearRedirect({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  redirect(`/p/${encodeURIComponent(slug)}/${PublishedFiscalYears.defaultYear}`);
}

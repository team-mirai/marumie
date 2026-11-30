import "server-only";
import { notFound, redirect } from "next/navigation";
import { loadOrganizations } from "@/server/contexts/public-finance/presentation/loaders/load-organizations";
import { PublishedFiscalYears } from "@/server/contexts/public-finance/domain/models/published-fiscal-years";

interface TransactionsPageProps {
  params: Promise<{
    slug: string;
  }>;
}

export default async function TransactionsPage({ params }: TransactionsPageProps) {
  const { slug } = await params;

  // slugの妥当性をチェック
  const { organizations } = await loadOrganizations();
  const isValidSlug = organizations.some((org) => org.slug === slug);

  if (!isValidSlug) {
    notFound();
    return;
  }

  // デフォルト年度にリダイレクト
  redirect(`/o/${slug}/${PublishedFiscalYears.defaultYear}/transactions`);
}

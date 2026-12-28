import { loadJournalReview } from "@/server/contexts/research-fund/presentation/loaders/load-journal-review";
import { JournalReview } from "@/client/components/research-fund/JournalReview";
import { requireRolePage } from "@/server/contexts/auth/presentation/loaders/require-role-page";
export default async function JournalReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; bookId: string }>;
  searchParams: Promise<{ status?: string; ids?: string | string[] }>;
}) {
  await requireRolePage("research_fund");
  const { id, bookId } = await params;
  const { status, ids } = await searchParams;
  const data = await loadJournalReview(id, bookId);
  return <JournalReview key={bookId} initialStatus={status} initialIds={ids} {...data} />;
}

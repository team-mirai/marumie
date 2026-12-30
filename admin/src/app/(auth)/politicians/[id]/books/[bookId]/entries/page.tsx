import {
  findUnselectedJournalTarget,
  loadJournalReview,
} from "@/server/contexts/research-fund/presentation/loaders/load-journal-review";
import { JournalReview } from "@/client/components/research-fund/JournalReview";
import { ReceiptLinkTargetSwitch } from "@/client/components/research-fund/ReceiptLinkTargetSwitch";
import { parseReceiptLink } from "@/client/lib/research-fund-receipt-link";
import { requireRolePage } from "@/server/contexts/auth/presentation/loaders/require-role-page";
export default async function JournalReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; bookId: string }>;
  searchParams: Promise<{
    status?: string;
    ids?: string | string[];
    receipt?: string | string[];
    page?: string | string[];
  }>;
}) {
  await requireRolePage("research_fund");
  const { id, bookId } = await params;
  const { status, ids, receipt, page } = await searchParams;
  const link = parseReceiptLink(receipt, page);
  if (link !== null) {
    const unselected = await findUnselectedJournalTarget(id, bookId);
    if (unselected !== null) return <ReceiptLinkTargetSwitch target={unselected} link={link} />;
  }
  const data = await loadJournalReview(id, bookId);
  return (
    <JournalReview
      key={bookId}
      initialStatus={status}
      initialIds={ids}
      initialReceipt={link}
      {...data}
    />
  );
}

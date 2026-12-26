import { isUnsettledAdvance } from "@/server/contexts/research-fund/domain/models/advance";
import {
  isAccountUnconfirmed,
  type ReviewEntry,
} from "@/server/contexts/research-fund/domain/models/journal-review";
import { isPayeeUnset } from "@/server/contexts/research-fund/domain/models/payee";
import { isReceiptMissing } from "@/server/contexts/research-fund/domain/models/receipt-absence";
import { RECEIPT_CATEGORIES } from "@/server/contexts/research-fund/domain/models/receipt-categories";

interface JournalListFilter {
  month: string;
  advancer: string;
  unsettledOnly: boolean;
  payeeUnsetOnly: boolean;
  receiptMissingOnly: boolean;
  query: string;
}

export function journalAccountLabel(entry: Pick<ReviewEntry, "source" | "accountKey">): string {
  if (entry.source === "grant") return "支給";
  const label = RECEIPT_CATEGORIES[entry.accountKey as keyof typeof RECEIPT_CATEGORIES]?.label;
  return isAccountUnconfirmed(entry.accountKey) || label === undefined ? "要確認" : label;
}

function matchesQuery(
  entry: ReviewEntry,
  query: string,
  payeeNames: ReadonlyMap<string, string>,
): boolean {
  const needle = query.trim().toLowerCase();
  if (needle === "") return true;
  const payeeName =
    entry.source !== "grant" && entry.payeeId !== null ? payeeNames.get(entry.payeeId) : undefined;
  return [journalAccountLabel(entry), entry.description, payeeName].some((text) =>
    text?.toLowerCase().includes(needle),
  );
}

export function filterJournalEntries(
  entries: readonly ReviewEntry[],
  filter: JournalListFilter,
  payeeNames: ReadonlyMap<string, string>,
): ReviewEntry[] {
  return entries.filter(
    (e) =>
      (!filter.month || e.entryDate.slice(5, 7) === filter.month) &&
      (!filter.unsettledOnly || isUnsettledAdvance(e)) &&
      (filter.advancer === "" || e.advancedBy === filter.advancer) &&
      (!filter.payeeUnsetOnly || isPayeeUnset(e)) &&
      (!filter.receiptMissingOnly || isReceiptMissing(e)) &&
      matchesQuery(e, filter.query, payeeNames),
  );
}

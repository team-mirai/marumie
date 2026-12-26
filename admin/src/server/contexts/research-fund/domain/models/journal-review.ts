import { z } from "zod";
import type { JournalEntry } from "@/server/contexts/research-fund/domain/models/journal-entry";
import type { ReceiptIssuer } from "@/server/contexts/research-fund/domain/models/extracted-receipt";
import type { LegalCategoryOverride } from "@/server/contexts/research-fund/domain/models/legal-category-override";
import type { PayeeLinkSource } from "@/server/contexts/research-fund/domain/models/payee";
import { MAX_JOURNAL_AMOUNT } from "@/server/contexts/research-fund/domain/models/journal-amount";
import type {
  JournalLine,
  ResearchFundAccount,
} from "@/server/contexts/research-fund/domain/models/journal-posting";

export const journalEditSchema = z.object({
  entryDate: z.iso.date(),
  description: z.string().trim().min(1).max(255),
  amount: z.number().int().positive().max(MAX_JOURNAL_AMOUNT),
  accountKey: z.string().min(1).max(50),
  note: z.string(),
  memo: z.string(),
});
export type JournalEdit = z.infer<typeof journalEditSchema>;
export interface ReviewAccount extends ResearchFundAccount {
  label: string;
  legalLabel: string | null;
  legalCategoryKey: string | null;
}
const UNCONFIRMED_ACCOUNT_KEY = "needs-review";
export function isAccountUnconfirmed(accountKey: string): boolean {
  return accountKey === UNCONFIRMED_ACCOUNT_KEY;
}
export function legalLabelOf(
  accounts: readonly ReviewAccount[],
  accountKey: string,
): string | null {
  if (isAccountUnconfirmed(accountKey)) return null;
  return accounts.find((a) => a.key === accountKey)?.legalLabel ?? null;
}
export interface ReviewEntry extends JournalEdit, JournalEntry {
  id: string;
  source: "scan" | "manual" | "grant";
  documentId: string | null;
  splitGroup: string | null;
  updatedAt: string;
  model: string | null;
  promptVersion: number | null;
  advancedBy: string | null;
  settledAt: string | null;
  payeeId: string | null;
  payeeLinkSource: PayeeLinkSource | null;
  receiptAbsent: boolean;
  receiptAbsenceReason: string | null;
  receiptNumber: number | null;
  issuer: ReceiptIssuer | null;
  legalCategoryOverride: LegalCategoryOverride | null;
}
export interface JournalWrite extends JournalEdit {
  hash: string;
  lines: readonly JournalLine[];
  status: ReviewEntry["status"];
}
export class JournalReviewError extends Error {}

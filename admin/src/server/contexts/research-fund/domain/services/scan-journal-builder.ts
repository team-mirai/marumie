import "server-only";
import type { ExtractedReceipt } from "@/server/contexts/research-fund/domain/models/extracted-receipt";
import {
  JournalEntry,
  type JournalEntryStatus,
} from "@/server/contexts/research-fund/domain/models/journal-entry";
import { JournalEntryHash } from "@/server/contexts/research-fund/domain/models/journal-entry-hash";
import {
  JournalPosting,
  type JournalLine,
  type ResearchFundAccount,
} from "@/server/contexts/research-fund/domain/models/journal-posting";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";
import { BANK_ACCOUNT_KEY } from "@/shared/research-fund/journal-line";

const ASSET_ACCOUNT_KEY = BANK_ACCOUNT_KEY;

export interface ScanDraftEntry {
  entryDate: string;
  description: string;
  accountKey: string;
  amount: number;
  note: string | null;
  memo: string | null;
  splitGroup: string | null;
  hash: string;
  lines: readonly JournalLine[];
  status: JournalEntryStatus;
}

export function buildScanDraftEntries(
  receipt: ExtractedReceipt,
  context: { documentId: string; accounts: readonly ResearchFundAccount[] },
): ResearchFundResult<ScanDraftEntry[]> {
  const accountByKey = new Map(context.accounts.map((account) => [account.key, account]));
  const assetAccount = accountByKey.get(ASSET_ACCOUNT_KEY);
  if (!assetAccount) {
    return invalidResearchFundResult(
      "assetAccount",
      RF_ERROR_CODES.INVALID_ACCOUNT,
      "決済科目（普通預金）の科目マスタがありません",
    );
  }

  const entries: ScanDraftEntry[] = [];
  const seen = new Map<string, number>();
  for (const [index, item] of receipt.items.entries()) {
    const account = accountByKey.get(item.category_key);
    if (!account) {
      return invalidResearchFundResult(
        `items.${index}.category_key`,
        RF_ERROR_CODES.INVALID_ACCOUNT,
        `読み取られたカテゴリ「${item.category_key}」に対応する科目がありません`,
      );
    }
    const posting = JournalPosting.generate({
      pattern: "expense",
      source: "scan",
      amount: item.amount,
      account,
      assetAccount,
    });
    if (posting.status === "invalid") return posting;
    const entryDate = item.date ?? receipt.date;
    const key = itemKey(entryDate, item.amount, item.item);
    const occurrence = (seen.get(key) ?? 0) + 1;
    seen.set(key, occurrence);
    const hash = JournalEntryHash.generate({
      entryDate,
      amount: item.amount,
      description: item.item,
      documentId: context.documentId,
      discriminator: occurrence > 1 ? occurrence - 1 : null,
    });
    if (hash.status === "invalid") return hash;
    entries.push({
      entryDate,
      description: item.item,
      accountKey: account.key,
      amount: item.amount,
      note: item.note,
      memo: item.memo,
      splitGroup: resolveSplitGroup(receipt.items.length, context.documentId),
      hash: hash.value,
      lines: posting.value.lines,
      status: JournalEntry.initialStatus("scan"),
    });
  }
  return { status: "valid", value: entries };
}

function resolveSplitGroup(itemCount: number, documentId: string): string | null {
  if (itemCount <= 1) return null;
  return `doc-${documentId}`;
}

function itemKey(entryDate: string, amount: number, description: string): string {
  return JSON.stringify([entryDate, amount, description]);
}

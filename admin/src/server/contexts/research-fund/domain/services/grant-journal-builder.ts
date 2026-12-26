import "server-only";
import {
  grantDescription,
  grantEntryDate,
  validateGrantAmount,
  validateGrantEntryDate,
  type GrantWrite,
} from "@/server/contexts/research-fund/domain/models/grant-registration";
import { JournalEntry } from "@/server/contexts/research-fund/domain/models/journal-entry";
import { JournalEntryHash } from "@/server/contexts/research-fund/domain/models/journal-entry-hash";
import {
  JournalPosting,
  type ResearchFundAccount,
} from "@/server/contexts/research-fund/domain/models/journal-posting";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";
import { BANK_ACCOUNT_KEY, GRANT_INCOME_ACCOUNT_KEY } from "@/shared/research-fund/journal-line";

const INCOME_ACCOUNT_KEY = GRANT_INCOME_ACCOUNT_KEY;
const ASSET_ACCOUNT_KEY = BANK_ACCOUNT_KEY;

interface GrantJournalWriteInput {
  month: string;
  termStart: string;
  amount: number;
  entryDate?: string;
  description?: string;
  accounts: readonly ResearchFundAccount[];
}

export function buildGrantJournalWrite(
  input: GrantJournalWriteInput,
): ResearchFundResult<GrantWrite> {
  const { month, termStart, accounts } = input;
  const entryDate = validateGrantEntryDate(
    month,
    termStart,
    input.entryDate ?? grantEntryDate(month, termStart),
  );
  if (entryDate.status === "invalid") return entryDate;
  const amount = validateGrantAmount(input.amount);
  if (amount.status === "invalid") return amount;
  const account = accounts.find((candidate) => candidate.key === INCOME_ACCOUNT_KEY);
  const assetAccount = accounts.find((candidate) => candidate.key === ASSET_ACCOUNT_KEY);
  if (!account || !assetAccount)
    return invalidResearchFundResult(
      "account",
      RF_ERROR_CODES.INVALID_ACCOUNT,
      "科目が見つかりません",
    );
  const posting = JournalPosting.generate({
    pattern: "grant",
    source: "grant",
    amount: amount.value,
    account,
    assetAccount,
  });
  if (posting.status === "invalid") return posting;
  const description = input.description ?? grantDescription(month);
  const hash = JournalEntryHash.generate({
    entryDate: entryDate.value,
    amount: amount.value,
    description,
    documentId: null,
  });
  if (hash.status === "invalid") return hash;
  return {
    status: "valid",
    value: {
      entryDate: entryDate.value,
      description,
      amount: amount.value,
      hash: hash.value,
      lines: posting.value.lines,
      status: JournalEntry.initialStatus("grant"),
    },
  };
}

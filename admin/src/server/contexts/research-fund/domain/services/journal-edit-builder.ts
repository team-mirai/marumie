import "server-only";
import { JournalOperation } from "@/server/contexts/research-fund/domain/models/journal-operation";
import type { ResearchFundAccount } from "@/server/contexts/research-fund/domain/models/journal-posting";
import {
  journalEditSchema,
  type JournalEdit,
  type JournalWrite,
  type ReviewEntry,
} from "@/server/contexts/research-fund/domain/models/journal-review";
import { buildExpenseJournalWrite } from "@/server/contexts/research-fund/domain/services/expense-journal-builder";
import { buildGrantJournalWrite } from "@/server/contexts/research-fund/domain/services/grant-journal-builder";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

interface JournalEditWriteInput {
  entry: ReviewEntry;
  raw: JournalEdit;
  approve: boolean;
  year: number | null;
  termStart: string | null;
  accounts: readonly ResearchFundAccount[];
}

export function buildJournalEditWrite(
  input: JournalEditWriteInput,
): ResearchFundResult<JournalWrite> {
  const { entry, raw, approve, year, accounts } = input;
  if (entry.source === "grant") return buildGrantEditWrite(input);
  return buildExpenseJournalWrite({
    raw,
    source: entry.source,
    documentId: entry.documentId,
    status: approve ? "approved" : entry.status,
    year,
    accounts,
  });
}

function buildGrantEditWrite({
  entry,
  raw,
  termStart,
  accounts,
}: JournalEditWriteInput): ResearchFundResult<JournalWrite> {
  const parsed = journalEditSchema.safeParse(raw);
  if (!parsed.success)
    return invalidResearchFundResult(
      "entryDate",
      RF_ERROR_CODES.INVALID_JOURNAL_INPUT,
      "支給日を正しく入力してください",
    );
  const edit = parsed.data;
  const rejection = JournalOperation.editGrant(entry, edit);
  if (rejection)
    return invalidResearchFundResult("input", RF_ERROR_CODES.INVALID_JOURNAL_INPUT, rejection.one);
  if (!termStart)
    return invalidResearchFundResult(
      "book",
      RF_ERROR_CODES.INVALID_BOOK_METADATA,
      "帳簿が見つかりません",
    );
  const write = buildGrantJournalWrite({
    month: entry.entryDate.slice(0, 7),
    termStart,
    entryDate: edit.entryDate,
    amount: entry.amount,
    description: entry.description,
    accounts,
  });
  if (write.status === "invalid") return write;
  return {
    status: "valid",
    value: {
      ...edit,
      entryDate: write.value.entryDate,
      status: entry.status,
      hash: write.value.hash,
      lines: write.value.lines,
    },
  };
}

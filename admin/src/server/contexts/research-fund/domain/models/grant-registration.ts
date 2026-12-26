import { isCalendarDate } from "@/server/contexts/research-fund/domain/models/calendar-date";
import {
  INVALID_JOURNAL_AMOUNT_MESSAGE,
  isJournalAmount,
} from "@/server/contexts/research-fund/domain/models/journal-amount";
import type { JournalEntryStatus } from "@/server/contexts/research-fund/domain/models/journal-entry";
import type { JournalLine } from "@/server/contexts/research-fund/domain/models/journal-posting";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

export class GrantRegistrationError extends Error {}

export interface GrantWrite {
  entryDate: string;
  description: string;
  amount: number;
  hash: string;
  lines: readonly JournalLine[];
  status: JournalEntryStatus;
}

export function grantEntryDate(month: string, termStart: string): string {
  return month === termStart.slice(0, 7) ? termStart : `${month}-01`;
}

interface GrantEntryDateRange {
  first: string;
  last: string;
}

export function grantEntryDateRange(month: string, termStart: string): GrantEntryDateRange {
  const monthEnd = new Date(`${month}-01T00:00:00.000Z`);
  monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1, 0);
  return { first: grantEntryDate(month, termStart), last: monthEnd.toISOString().slice(0, 10) };
}

export function validateGrantEntryDate(
  month: string,
  termStart: string,
  entryDate: string,
): ResearchFundResult<string> {
  if (!isCalendarDate(entryDate))
    return invalidResearchFundResult(
      "entryDate",
      RF_ERROR_CODES.INVALID_DATE,
      "支給日は実在する日をYYYY-MM-DD形式で指定してください",
    );
  const range = grantEntryDateRange(month, termStart);
  if (entryDate.slice(0, 7) !== month || entryDate > range.last)
    return invalidResearchFundResult(
      "entryDate",
      RF_ERROR_CODES.INVALID_DATE,
      "支給日はその月の日付を指定してください",
    );
  if (entryDate < range.first)
    return invalidResearchFundResult(
      "entryDate",
      RF_ERROR_CODES.INVALID_DATE,
      "支給日は当選日以降の日付を指定してください",
    );
  return { status: "valid", value: entryDate };
}

export function validateGrantAmount(amount: unknown): ResearchFundResult<number> {
  if (typeof amount !== "number" || !isJournalAmount(amount))
    return invalidResearchFundResult(
      "amount",
      RF_ERROR_CODES.INVALID_AMOUNT,
      INVALID_JOURNAL_AMOUNT_MESSAGE,
    );
  return { status: "valid", value: amount };
}

export function grantDescription(month: string): string {
  return `調査研究広報滞在費 ${Number(month.slice(5, 7))}月分`;
}

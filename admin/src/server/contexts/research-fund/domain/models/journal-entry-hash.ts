import "server-only";
import { createHash } from "node:crypto";
import { isCalendarDate } from "@/server/contexts/research-fund/domain/models/calendar-date";
import {
  INVALID_JOURNAL_AMOUNT_MESSAGE,
  isJournalAmount,
} from "@/server/contexts/research-fund/domain/models/journal-amount";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

export interface JournalEntryHash {
  entryDate: string;
  amount: number;
  description: string;
  documentId?: string | null;
  discriminator?: number | null;
}

export const JournalEntryHash = {
  generate(input: JournalEntryHash): ResearchFundResult<string> {
    const { entryDate, amount, description } = input;
    if (!isCalendarDate(entryDate)) {
      return invalidResearchFundResult(
        "entryDate",
        RF_ERROR_CODES.INVALID_DATE,
        "日付は実在する日をYYYY-MM-DD形式で指定してください",
      );
    }
    if (!isJournalAmount(amount)) {
      return invalidResearchFundResult(
        "amount",
        RF_ERROR_CODES.INVALID_AMOUNT,
        INVALID_JOURNAL_AMOUNT_MESSAGE,
      );
    }
    if (!description.trim()) {
      return invalidResearchFundResult(
        "description",
        RF_ERROR_CODES.INVALID_DESCRIPTION,
        "項目名を指定してください",
      );
    }
    const documentId = input.documentId ?? null;
    if (documentId !== null && !documentId.trim()) {
      return invalidResearchFundResult(
        "documentId",
        RF_ERROR_CODES.INVALID_DOCUMENT,
        "書類IDを指定するか、書類がない場合はnullにしてください",
      );
    }
    const discriminator = input.discriminator ?? null;
    if (discriminator !== null && (!Number.isSafeInteger(discriminator) || discriminator < 1)) {
      return invalidResearchFundResult(
        "discriminator",
        RF_ERROR_CODES.INVALID_AMOUNT,
        "連番は1以上の整数で指定してください",
      );
    }
    // why: 連番を足す前に保存した仕訳の hash と一致させるため、連番が無いときは入力の並びを変えない
    const content = JSON.stringify(
      discriminator === null
        ? [entryDate, amount, description, documentId]
        : [entryDate, amount, description, documentId, discriminator],
    );
    return { status: "valid", value: createHash("sha256").update(content, "utf8").digest("hex") };
  },
};

import { isCalendarDate } from "@/server/contexts/research-fund/domain/models/calendar-date";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";
export interface BookMetadata {
  asOfDate: string;
  nextUpdateNote: string;
  policyComment: string;
}
export interface Book extends BookMetadata {
  id: string;
  financialYear: number;
  status: "preparing" | "active" | "closed";
  publishedThrough: string | null;
}

const POLICY_COMMENT_MAX_LENGTH = 2000;

export const Book = {
  validateYear(year: number): ResearchFundResult<number> {
    if (!Number.isInteger(year) || year < 1900 || year > 9999)
      return invalidResearchFundResult(
        "financialYear",
        RF_ERROR_CODES.INVALID_BOOK_YEAR,
        "年度は1900〜9999の整数で指定してください",
      );
    return { status: "valid", value: year };
  },
  normalizePolicyComment(value: unknown): ResearchFundResult<string> {
    if (typeof value !== "string")
      return invalidResearchFundResult(
        "policyComment",
        RF_ERROR_CODES.INVALID_POLICY_COMMENT,
        "活用方針の入力が不正です",
      );
    const trimmed = value.trim();
    if (trimmed.length > POLICY_COMMENT_MAX_LENGTH)
      return invalidResearchFundResult(
        "policyComment",
        RF_ERROR_CODES.INVALID_POLICY_COMMENT,
        `活用方針は${POLICY_COMMENT_MAX_LENGTH}文字以内で入力してください`,
      );
    return { status: "valid", value: trimmed };
  },
  validateMetadata(input: BookMetadata): ResearchFundResult<BookMetadata> {
    if (
      !input ||
      typeof input.asOfDate !== "string" ||
      typeof input.nextUpdateNote !== "string" ||
      typeof input.policyComment !== "string"
    )
      return invalidResearchFundResult(
        "metadata",
        RF_ERROR_CODES.INVALID_BOOK_METADATA,
        "帳簿情報の入力が不正です",
      );
    if (input.asOfDate && !isCalendarDate(input.asOfDate))
      return invalidResearchFundResult(
        "asOfDate",
        RF_ERROR_CODES.INVALID_DATE,
        "時点の日付を正しく入力してください",
      );
    const policyComment = Book.normalizePolicyComment(input.policyComment);
    if (policyComment.status === "invalid") return policyComment;
    return {
      status: "valid",
      value: {
        asOfDate: input.asOfDate,
        nextUpdateNote: input.nextUpdateNote.trim(),
        policyComment: policyComment.value,
      },
    };
  },
};

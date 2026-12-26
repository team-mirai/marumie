import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";
import type {
  LegalCategoryCatalog,
  ResearchFundLegalCategory,
} from "@/shared/research-fund/legal-category";

export const LEGAL_CATEGORY_OVERRIDE_REASON_MAX_LENGTH = 500;

export interface LegalCategoryOverride extends ResearchFundLegalCategory {
  readonly reason: string;
}

export interface LegalCategoryOverrideInput {
  readonly legalCategoryKey: string;
  readonly reason: string;
}

interface OverridableEntry {
  readonly source: "scan" | "manual" | "grant";
  readonly status: "draft" | "approved" | "published";
}

// why: まる見えの導入前に報告書を提出済みの年度には、報告書で使った区分が科目の既定と違う仕訳がある（#1880）
export const LegalCategoryOverridePolicy = {
  entryRejection(entry: OverridableEntry, allowed: boolean): string | null {
    if (!allowed) return "この帳簿では法定区分の上書きが許可されていません";
    if (entry.source === "grant") return "支給の仕訳の法定区分は上書きできません";
    if (entry.status === "published")
      return "公開中の仕訳の法定区分は変更できません。先に確認済に戻してください";
    return null;
  },

  validate(
    input: LegalCategoryOverrideInput,
    accountLegalCategoryKey: string | null,
    catalog: LegalCategoryCatalog,
  ): ResearchFundResult<LegalCategoryOverrideInput> {
    if (!input || typeof input.legalCategoryKey !== "string" || typeof input.reason !== "string")
      return invalid("legalCategoryOverride", "法定区分の上書きの入力が不正です");
    if (accountLegalCategoryKey === null)
      return invalid(
        "accountKey",
        "法定区分を持たない科目（要確認など）の仕訳は上書きできません。先に科目を確定してください",
      );
    if (!catalog.has(input.legalCategoryKey))
      return invalid("legalCategoryKey", "上書きする法定区分を選んでください");
    if (input.legalCategoryKey === accountLegalCategoryKey)
      return invalid(
        "legalCategoryKey",
        "科目の既定と同じ区分です。既定に戻すときは上書きを外してください",
      );
    const reason = input.reason.trim();
    if (reason.length === 0) return invalid("reason", "上書きの理由を入力してください");
    if (reason.length > LEGAL_CATEGORY_OVERRIDE_REASON_MAX_LENGTH)
      return invalid(
        "reason",
        `上書きの理由は${LEGAL_CATEGORY_OVERRIDE_REASON_MAX_LENGTH}文字以内で入力してください`,
      );
    return { status: "valid", value: { legalCategoryKey: input.legalCategoryKey, reason } };
  },

  removalRejection(override: LegalCategoryOverride | null): string | null {
    if (override !== null) return null;
    return "この仕訳の法定区分は上書きされていません";
  },

  accountChangeRejection(
    override: LegalCategoryOverride | null,
    nextAccountLegalCategoryKey: string | null,
  ): string | null {
    if (override === null || nextAccountLegalCategoryKey !== null) return null;
    return "法定区分を上書き中の仕訳は、法定区分を持たない科目（要確認など）にできません。先に上書きを外してください";
  },

  revocationRejection(overrideCount: number): string | null {
    if (overrideCount === 0) return null;
    return `法定区分を上書き中の仕訳が${overrideCount}件あるため、許可を取り消せません。先に各仕訳の上書きを外してください`;
  },
};

function invalid(path: string, message: string) {
  return invalidResearchFundResult(path, RF_ERROR_CODES.INVALID_LEGAL_CATEGORY_OVERRIDE, message);
}

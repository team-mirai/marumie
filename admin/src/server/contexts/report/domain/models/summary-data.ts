import {
  type ValidationError,
  ValidationErrorCode,
} from "@/server/contexts/report/domain/types/validation";

// why: 様式その2 の金額は NUMBER 12 桁まで（docs/reference/report-format.md）
export const SUMMARY_AMOUNT_MAX = 999_999_999_999;

// why: 項目名は様式その2 の XML タグ名に合わせている（日本語の項目名は docs/reference/report-format.md）
export interface SummaryData {
  syunyuSgk: number;
  zennenKksGk: number;
  honnenSyunyuGk: number;
  sisyutuSgk: number;
  yokunenKksGk: number;

  kojinFutanKgk: number | null;
  kojinFutanSu: number | null;

  kojinKifuGk: number;
  kojinKifuBikou: string | null;
  tokuteiKifuGk: number | null;
  tokuteiKifuBikou: string | null;
  hojinKifuGk: number | null;
  hojinKifuBikou: string | null;
  seijiKifuGk: number | null;
  seijiKifuBikou: string | null;
  kifuSkeiGk: number;
  kifuSkeiBikou: string | null;
  atusenGk: number | null;
  atusenBikou: string | null;
  tokumeiKifuGk: number | null;
  tokumeiBikou: string | null;
  kifuGkeiGk: number;
  kifuGkeiBikou: string | null;
}

export const SummaryData = {
  validate: (summary: SummaryData): ValidationError[] => {
    const totals = [
      { key: "syunyuSgk", label: "収入総額" },
      { key: "sisyutuSgk", label: "支出総額" },
      { key: "yokunenKksGk", label: "翌年繰越額" },
    ] as const;

    return totals
      .filter(({ key }) => summary[key] > SUMMARY_AMOUNT_MAX)
      .map(({ key, label }) => ({
        path: `summary.${key}`,
        code: ValidationErrorCode.INVALID_VALUE,
        message: `${label}が様式の上限（12桁）を超えています。前年繰越額と取引の金額を確認してください`,
        severity: "error",
      }));
  },
};

import {
  SUMMARY_AMOUNT_MAX,
  SummaryData,
} from "@/server/contexts/report/domain/models/summary-data";
import { ValidationErrorCode } from "@/server/contexts/report/domain/types/validation";

const createSummary = (overrides: Partial<SummaryData> = {}): SummaryData => ({
  syunyuSgk: 0,
  zennenKksGk: 0,
  honnenSyunyuGk: 0,
  sisyutuSgk: 0,
  yokunenKksGk: 0,
  kojinFutanKgk: null,
  kojinFutanSu: null,
  kojinKifuGk: 0,
  kojinKifuBikou: null,
  tokuteiKifuGk: null,
  tokuteiKifuBikou: null,
  hojinKifuGk: null,
  hojinKifuBikou: null,
  seijiKifuGk: null,
  seijiKifuBikou: null,
  kifuSkeiGk: 0,
  kifuSkeiBikou: null,
  atusenGk: null,
  atusenBikou: null,
  tokumeiKifuGk: null,
  tokumeiBikou: null,
  kifuGkeiGk: 0,
  kifuGkeiBikou: null,
  ...overrides,
});

describe("SummaryData.validate", () => {
  it.each(["syunyuSgk", "sisyutuSgk", "yokunenKksGk"] as const)(
    "%s は 12 桁まで許容し、13 桁ならエラーを返す",
    (key) => {
      expect(SummaryData.validate(createSummary({ [key]: SUMMARY_AMOUNT_MAX }))).toEqual([]);
      expect(SummaryData.validate(createSummary({ [key]: SUMMARY_AMOUNT_MAX + 1 }))).toEqual([
        expect.objectContaining({
          path: `summary.${key}`,
          code: ValidationErrorCode.INVALID_VALUE,
          severity: "error",
        }),
      ]);
    },
  );
});

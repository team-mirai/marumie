/**
 * Grant Expenditure Types
 *
 * Domain models for SYUUSHI07_16 (本部又は支部に対する交付金の支出).
 * This extracts grant expenditure details from SYUUSHI07_14 and SYUUSHI07_15.
 */

import type { ExpenseRow } from "@/server/contexts/report/domain/models/expense-transaction";
import {
  type ValidationError,
  ValidationErrorCode,
} from "@/server/contexts/report/domain/types/validation";

/**
 * シート16の明細行
 */
export interface GrantExpenditureRow {
  ichirenNo: string;
  shisyutuKmk: string; // 支出項目（費目名）
  kingaku: number;
  dt: Date;
  honsibuNm: string; // 本支部名称（= NM）
  jimuAdr: string; // 主たる事務所の所在地（= ADR）
  bikou?: string;
}

/**
 * シート16のセクション
 */
export interface GrantExpenditureSection {
  totalAmount: number; // KINGAKU_GK
  rows: GrantExpenditureRow[];
}

/**
 * カテゴリキーから費目名へのマッピング
 */
const CATEGORY_TO_SHISYUTU_KMK = {
  "utility-expenses": "光熱水費",
  "supplies-expenses": "備品・消耗品費",
  "office-expenses": "事務所費",
  "organization-expenses": "組織活動費",
  "election-expenses": "選挙関係費",
  "publication-expenses": "機関紙誌の発行事業費",
  "advertising-expenses": "宣伝事業費",
  "fundraising-party-expenses": "政治資金パーティー開催事業費",
  "other-business-expenses": "その他の事業費",
  "research-expenses": "調査研究費",
  "donation-grant-expenses": "寄附・交付金",
  "other-political-expenses": "その他の経費",
} as const satisfies Record<string, string>;

/** その16 の費目のキー（その13 の費目別の交付金額を引くときにも使う） */
export type GrantCategoryKey = keyof typeof CATEGORY_TO_SHISYUTU_KMK;

/**
 * ExpenseRow から GrantExpenditureRow に変換する
 */
function convertToGrantExpenditureRow(
  row: ExpenseRow,
  categoryKey: string,
  index: number,
): GrantExpenditureRow {
  return {
    ichirenNo: (index + 1).toString(),
    shisyutuKmk: (CATEGORY_TO_SHISYUTU_KMK as Record<string, string>)[categoryKey] ?? categoryKey,
    kingaku: row.kingaku,
    dt: row.dt,
    honsibuNm: row.nm,
    jimuAdr: row.adr,
    bikou: row.bikou,
  };
}

/**
 * fromExpenseSections の入力型
 */
export interface FromExpenseSectionsInput {
  utilityExpenses: { rows: ExpenseRow[] };
  suppliesExpenses: { rows: ExpenseRow[] };
  officeExpenses: { rows: ExpenseRow[] };
  organizationExpenses: Array<{ rows: ExpenseRow[] }>;
  electionExpenses: Array<{ rows: ExpenseRow[] }>;
  publicationExpenses: Array<{ rows: ExpenseRow[] }>;
  advertisingExpenses: Array<{ rows: ExpenseRow[] }>;
  fundraisingPartyExpenses: Array<{ rows: ExpenseRow[] }>;
  otherBusinessExpenses: Array<{ rows: ExpenseRow[] }>;
  researchExpenses: Array<{ rows: ExpenseRow[] }>;
  donationGrantExpenses: Array<{ rows: ExpenseRow[] }>;
  otherPoliticalExpenses: Array<{ rows: ExpenseRow[] }>;
}

/**
 * GrantExpenditureSection に関連するドメインロジック
 */
export const GrantExpenditureSection = {
  /**
   * 経常経費と政治活動費のセクションから交付金フラグ付き明細を抽出してセクションを構築する
   */
  fromExpenseSections(input: FromExpenseSectionsInput): GrantExpenditureSection {
    const grantRows: GrantExpenditureRow[] = [];

    // 経常経費から交付金フラグ付き明細を抽出
    const extractFromRegularExpense = (rows: ExpenseRow[], categoryKey: string) => {
      rows
        .filter((row) => row.koufukin === 1)
        .forEach((row) => {
          grantRows.push(convertToGrantExpenditureRow(row, categoryKey, grantRows.length));
        });
    };

    extractFromRegularExpense(input.utilityExpenses.rows, "utility-expenses");
    extractFromRegularExpense(input.suppliesExpenses.rows, "supplies-expenses");
    extractFromRegularExpense(input.officeExpenses.rows, "office-expenses");

    // 政治活動費から交付金フラグ付き明細を抽出
    const extractFromPoliticalExpense = (
      sections: Array<{ rows: ExpenseRow[] }>,
      categoryKey: string,
    ) => {
      for (const section of sections) {
        section.rows
          .filter((row) => row.koufukin === 1)
          .forEach((row) => {
            grantRows.push(convertToGrantExpenditureRow(row, categoryKey, grantRows.length));
          });
      }
    };

    extractFromPoliticalExpense(input.organizationExpenses, "organization-expenses");
    extractFromPoliticalExpense(input.electionExpenses, "election-expenses");
    extractFromPoliticalExpense(input.publicationExpenses, "publication-expenses");
    extractFromPoliticalExpense(input.advertisingExpenses, "advertising-expenses");
    extractFromPoliticalExpense(input.fundraisingPartyExpenses, "fundraising-party-expenses");
    extractFromPoliticalExpense(input.otherBusinessExpenses, "other-business-expenses");
    extractFromPoliticalExpense(input.researchExpenses, "research-expenses");
    extractFromPoliticalExpense(input.donationGrantExpenses, "donation-grant-expenses");
    extractFromPoliticalExpense(input.otherPoliticalExpenses, "other-political-expenses");

    // 連番を振り直す
    grantRows.forEach((row, index) => {
      row.ichirenNo = (index + 1).toString();
    });

    // 総額を計算
    const totalAmount = grantRows.reduce((sum, row) => sum + row.kingaku, 0);

    return {
      totalAmount,
      rows: grantRows,
    };
  },

  /**
   * 費目ごとの交付金の合計（様式その13の「うち本部又は支部に対する交付金」の欄に使う）
   *
   * その13 の交付金額は、その16 と同じ行から数える。その14・その15 の rows は明細記載の基準
   * （5万円）以上の取引だけなので、そこから数えると基準未満の交付金が抜け、その16 の合計と食い違う。
   */
  totalForCategory(section: GrantExpenditureSection, categoryKey: GrantCategoryKey): number {
    const shisyutuKmk = CATEGORY_TO_SHISYUTU_KMK[categoryKey];
    return section.rows
      .filter((row) => row.shisyutuKmk === shisyutuKmk)
      .reduce((sum, row) => sum + row.kingaku, 0);
  },

  /**
   * 明細行の必須項目を検証する
   *
   * 本支部名称・主たる事務所の所在地・金額はその16の必須記載事項。
   * 明細記載の基準（5万円）未満の交付金支出は、その14・その15の明細行の検証を通らないため、
   * ここで検証する。
   */
  validate(section: GrantExpenditureSection): ValidationError[] {
    const errors: ValidationError[] = [];
    const sheetName = "本部又は支部に対する交付金の支出";
    section.rows.forEach((row, index) => {
      const rowNum = index + 1;
      const rowPath = `expenses.grantExpenditures.rows[${index}]`;
      const label = `${sheetName}の${rowNum}行目（${row.shisyutuKmk}）`;
      if (!row.honsibuNm) {
        errors.push({
          path: `${rowPath}.honsibuNm`,
          code: ValidationErrorCode.REQUIRED,
          message: `${label}: 本支部の名称が入力されていません（取引先を紐付けてください）`,
          severity: "error",
        });
      }
      if (!row.jimuAdr) {
        errors.push({
          path: `${rowPath}.jimuAdr`,
          code: ValidationErrorCode.REQUIRED,
          message: `${label}: 主たる事務所の所在地が入力されていません（取引先を紐付けてください）`,
          severity: "error",
        });
      }
      if (!(row.kingaku > 0)) {
        errors.push({
          path: `${rowPath}.kingaku`,
          code: ValidationErrorCode.NEGATIVE_VALUE,
          message: `${label}: 金額は正の整数で入力してください`,
          severity: "error",
        });
      }
    });
    return errors;
  },

  /**
   * XMLのSHEET要素を出力すべきかを判定する
   */
  shouldOutputSheet(section: GrantExpenditureSection): boolean {
    return section.rows.length > 0;
  },
} as const;

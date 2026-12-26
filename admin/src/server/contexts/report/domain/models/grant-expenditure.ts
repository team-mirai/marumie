import {
  type ExpenseRow,
  isGrantExpenditureRow,
} from "@/server/contexts/report/domain/models/expense-transaction";
import {
  type ValidationError,
  ValidationErrorCode,
} from "@/server/contexts/report/domain/types/validation";

export interface GrantExpenditureRow {
  ichirenNo: string;
  shisyutuKmk: string;
  kingaku: number;
  dt: Date;
  honsibuNm: string;
  jimuAdr: string;
  bikou?: string;
}

export interface GrantExpenditureSection {
  totalAmount: number;
  rows: GrantExpenditureRow[];
}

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

export type GrantCategoryKey = keyof typeof CATEGORY_TO_SHISYUTU_KMK;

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

export const GrantExpenditureSection = {
  fromExpenseSections(input: FromExpenseSectionsInput): GrantExpenditureSection {
    const grantRows: GrantExpenditureRow[] = [];

    const extractFromRegularExpense = (rows: ExpenseRow[], categoryKey: string) => {
      rows.filter(isGrantExpenditureRow).forEach((row) => {
        grantRows.push(convertToGrantExpenditureRow(row, categoryKey, grantRows.length));
      });
    };

    extractFromRegularExpense(input.utilityExpenses.rows, "utility-expenses");
    extractFromRegularExpense(input.suppliesExpenses.rows, "supplies-expenses");
    extractFromRegularExpense(input.officeExpenses.rows, "office-expenses");

    const extractFromPoliticalExpense = (
      sections: Array<{ rows: ExpenseRow[] }>,
      categoryKey: string,
    ) => {
      for (const section of sections) {
        section.rows.filter(isGrantExpenditureRow).forEach((row) => {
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

    grantRows.forEach((row, index) => {
      row.ichirenNo = (index + 1).toString();
    });

    const totalAmount = grantRows.reduce((sum, row) => sum + row.kingaku, 0);

    return {
      totalAmount,
      rows: grantRows,
    };
  },

  totalForCategory(section: GrantExpenditureSection, categoryKey: GrantCategoryKey): number {
    const shisyutuKmk = CATEGORY_TO_SHISYUTU_KMK[categoryKey];
    return section.rows
      .filter((row) => row.shisyutuKmk === shisyutuKmk)
      .reduce((sum, row) => sum + row.kingaku, 0);
  },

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

  shouldOutputSheet(section: GrantExpenditureSection): boolean {
    return section.rows.length > 0;
  },
} as const;

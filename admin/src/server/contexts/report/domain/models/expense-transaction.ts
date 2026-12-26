import { sanitizeText, buildBikou } from "@/server/contexts/report/domain/models/transaction-utils";
import {
  isExpenseDetailRequired,
  resolveExpenseDetailAmount,
} from "@/server/contexts/report/domain/models/expense-detail-threshold";
import {
  type ValidationError,
  ValidationErrorCode,
} from "@/server/contexts/report/domain/types/validation";

interface BaseExpenseTransaction {
  transactionNo: string;
  friendlyCategory: string | null;
  label: string | null;
  description: string | null;
  memo: string | null;
  debitAmount: number;
  creditAmount: number;
  transactionDate: Date;
  counterpartName: string;
  counterpartAddress: string;
  isGrantExpenditure: boolean;
}

// why: コード値は様式の KOUFUKIN で決まっている
const KOUFUKIN = { NORMAL: 0, GRANT: 1 } as const;

export interface ExpenseRow {
  ichirenNo: string;
  mokuteki: string;
  kingaku: number;
  dt: Date;
  nm: string;
  adr: string;
  bikou?: string;
  ryousyu?: number;
  koufukin?: number;
}

export type PoliticalActivityExpenseRow = ExpenseRow;

interface RegularExpenseSection {
  totalAmount: number;
  underThresholdAmount: number;
  rows: ExpenseRow[];
}

interface PoliticalActivityExpenseSection {
  himoku: string;
  totalAmount: number;
  underThresholdAmount: number;
  rows: PoliticalActivityExpenseRow[];
}

// why: 様式その14 に人件費の欄は無く、人件費はその13 の総括表に合計額だけを記載する
export interface PersonnelExpenseSection {
  totalAmount: number;
}

function resolveAmount(tx: BaseExpenseTransaction): number {
  return resolveExpenseDetailAmount(tx.debitAmount, tx.creditAmount);
}

function isDetailRequired(tx: BaseExpenseTransaction): boolean {
  return isExpenseDetailRequired(tx.debitAmount, tx.creditAmount);
}

export function isGrantExpenditureRow(row: Pick<ExpenseRow, "koufukin">): boolean {
  return row.koufukin === KOUFUKIN.GRANT;
}

function toExpenseRow(tx: BaseExpenseTransaction, index: number): ExpenseRow {
  return {
    ichirenNo: (index + 1).toString(),
    mokuteki: sanitizeText(tx.friendlyCategory, 200),
    kingaku: resolveAmount(tx),
    dt: tx.transactionDate,
    nm: sanitizeText(tx.counterpartName, 120),
    adr: sanitizeText(tx.counterpartAddress, 120),
    bikou: buildBikou(tx.transactionNo, tx.memo, 160, 100),
    koufukin: tx.isGrantExpenditure ? KOUFUKIN.GRANT : KOUFUKIN.NORMAL,
  };
}

function aggregateExpenseSection(transactions: BaseExpenseTransaction[]): RegularExpenseSection {
  const totalAmount = transactions.reduce((sum, tx) => sum + resolveAmount(tx), 0);

  const detailedTransactions = transactions.filter((tx) => isDetailRequired(tx));
  const underThresholdTransactions = transactions.filter((tx) => !isDetailRequired(tx));

  const underThresholdAmount = underThresholdTransactions.reduce(
    (sum, tx) => sum + resolveAmount(tx),
    0,
  );

  const rows = detailedTransactions.map((tx, index) => toExpenseRow(tx, index));

  return { totalAmount, underThresholdAmount, rows };
}

// why: 様式その15 は費目（HIMOKU）を明細行ではなく SHEET ごとに持つので、費目ごとに SHEET を分ける
function aggregatePoliticalActivitySections(
  transactions: BaseExpenseTransaction[],
): PoliticalActivityExpenseSection[] {
  return groupByHimoku(transactions).map(([himoku, groupTransactions]) => ({
    himoku,
    ...aggregateExpenseSection(groupTransactions),
  }));
}

function groupByHimoku(
  transactions: BaseExpenseTransaction[],
): Array<[string, BaseExpenseTransaction[]]> {
  const groupedByHimoku = new Map<string, BaseExpenseTransaction[]>();
  for (const tx of transactions) {
    const himoku = tx.friendlyCategory ?? "";
    const group = groupedByHimoku.get(himoku) ?? [];
    group.push(tx);
    groupedByHimoku.set(himoku, group);
  }

  return Array.from(groupedByHimoku).sort(([a], [b]) => {
    if (a === "" && b !== "") return 1;
    if (a !== "" && b === "") return -1;
    return a.localeCompare(b, "ja");
  });
}

export const GrantExpenditureSource = {
  fromRegularExpenseTransactions(transactions: BaseExpenseTransaction[]): { rows: ExpenseRow[] } {
    return { rows: toGrantRows(transactions) };
  },

  fromPoliticalActivityTransactions(
    transactions: BaseExpenseTransaction[],
  ): Array<{ rows: ExpenseRow[] }> {
    return groupByHimoku(transactions).map(([, group]) => ({ rows: toGrantRows(group) }));
  },
} as const;

function toGrantRows(transactions: BaseExpenseTransaction[]): ExpenseRow[] {
  return transactions
    .filter((tx) => tx.isGrantExpenditure)
    .map((tx, index) => toExpenseRow(tx, index));
}

function validateExpenseRows(
  rows: ExpenseRow[],
  basePath: string,
  sectionName: string,
): ValidationError[] {
  const errors: ValidationError[] = [];

  rows.forEach((row, index) => {
    const rowNum = index + 1;
    const rowPath = `${basePath}.rows[${index}]`;

    if (!row.mokuteki) {
      errors.push({
        path: `${rowPath}.mokuteki`,
        code: ValidationErrorCode.REQUIRED,
        message: `${sectionName}の${rowNum}行目: 目的が入力されていません`,
        severity: "error",
      });
    } else if (row.mokuteki.length > 200) {
      errors.push({
        path: `${rowPath}.mokuteki`,
        code: ValidationErrorCode.MAX_LENGTH_EXCEEDED,
        message: `${sectionName}の${rowNum}行目: 目的は200文字以内で入力してください`,
        severity: "error",
      });
    }

    if (row.kingaku === undefined || row.kingaku === null) {
      errors.push({
        path: `${rowPath}.kingaku`,
        code: ValidationErrorCode.REQUIRED,
        message: `${sectionName}の${rowNum}行目: 金額が入力されていません`,
        severity: "error",
      });
    } else if (row.kingaku <= 0) {
      errors.push({
        path: `${rowPath}.kingaku`,
        code: ValidationErrorCode.NEGATIVE_VALUE,
        message: `${sectionName}の${rowNum}行目: 金額は正の整数で入力してください`,
        severity: "error",
      });
    }

    if (!row.dt) {
      errors.push({
        path: `${rowPath}.dt`,
        code: ValidationErrorCode.REQUIRED,
        message: `${sectionName}の${rowNum}行目: 年月日が入力されていません`,
        severity: "error",
      });
    }

    if (!row.nm) {
      errors.push({
        path: `${rowPath}.nm`,
        code: ValidationErrorCode.REQUIRED,
        message: `${sectionName}の${rowNum}行目: 氏名が入力されていません`,
        severity: "error",
      });
    } else if (row.nm.length > 120) {
      errors.push({
        path: `${rowPath}.nm`,
        code: ValidationErrorCode.MAX_LENGTH_EXCEEDED,
        message: `${sectionName}の${rowNum}行目: 氏名は120文字以内で入力してください`,
        severity: "error",
      });
    }

    if (!row.adr) {
      errors.push({
        path: `${rowPath}.adr`,
        code: ValidationErrorCode.REQUIRED,
        message: `${sectionName}の${rowNum}行目: 住所が入力されていません`,
        severity: "error",
      });
    } else if (row.adr.length > 120) {
      errors.push({
        path: `${rowPath}.adr`,
        code: ValidationErrorCode.MAX_LENGTH_EXCEEDED,
        message: `${sectionName}の${rowNum}行目: 住所は120文字以内で入力してください`,
        severity: "error",
      });
    }
  });

  return errors;
}

interface RegularExpenseSectionModel {
  fromTransactions: (transactions: BaseExpenseTransaction[]) => RegularExpenseSection;
  shouldOutputSheet: (section: RegularExpenseSection) => boolean;
  validate: (section: RegularExpenseSection) => ValidationError[];
}

function defineRegularExpenseSection(
  basePath: string,
  sectionName: string,
): RegularExpenseSectionModel {
  return {
    fromTransactions: (transactions) => aggregateExpenseSection(transactions),
    shouldOutputSheet: (section) => section.rows.length > 0 || section.totalAmount > 0,
    validate: (section) => validateExpenseRows(section.rows, basePath, sectionName),
  };
}

interface PoliticalActivityExpenseSectionModel {
  fromTransactions: (transactions: BaseExpenseTransaction[]) => PoliticalActivityExpenseSection[];
  shouldOutputSheet: (section: PoliticalActivityExpenseSection) => boolean;
  validate: (section: PoliticalActivityExpenseSection) => ValidationError[];
}

function definePoliticalActivityExpenseSection(
  basePath: string,
  sectionName: string,
): PoliticalActivityExpenseSectionModel {
  return {
    fromTransactions: (transactions) => aggregatePoliticalActivitySections(transactions),
    shouldOutputSheet: (section) => section.rows.length > 0 || section.totalAmount > 0,
    validate: (section) => validateExpenseRows(section.rows, basePath, sectionName),
  };
}

export type UtilityExpenseTransaction = BaseExpenseTransaction;
export type UtilityExpenseSection = RegularExpenseSection;
export const UtilityExpenseSection = defineRegularExpenseSection(
  "expenses.utilityExpenses",
  "光熱水費",
);

export type SuppliesExpenseTransaction = BaseExpenseTransaction;
export type SuppliesExpenseSection = RegularExpenseSection;
export const SuppliesExpenseSection = defineRegularExpenseSection(
  "expenses.suppliesExpenses",
  "備品・消耗品費",
);

export type OfficeExpenseTransaction = BaseExpenseTransaction;
export type OfficeExpenseSection = RegularExpenseSection;
export const OfficeExpenseSection = defineRegularExpenseSection(
  "expenses.officeExpenses",
  "事務所費",
);

export type OrganizationExpenseTransaction = BaseExpenseTransaction;
export type OrganizationExpenseSection = PoliticalActivityExpenseSection;
export const OrganizationExpenseSection = definePoliticalActivityExpenseSection(
  "expenses.organizationExpenses",
  "組織活動費",
);

export type ElectionExpenseTransaction = BaseExpenseTransaction;
export type ElectionExpenseSection = PoliticalActivityExpenseSection;
export const ElectionExpenseSection = definePoliticalActivityExpenseSection(
  "expenses.electionExpenses",
  "選挙関係費",
);

export type PublicationExpenseTransaction = BaseExpenseTransaction;
export type PublicationExpenseSection = PoliticalActivityExpenseSection;
export const PublicationExpenseSection = definePoliticalActivityExpenseSection(
  "expenses.publicationExpenses",
  "機関紙誌の発行事業費",
);

export type AdvertisingExpenseTransaction = BaseExpenseTransaction;
export type AdvertisingExpenseSection = PoliticalActivityExpenseSection;
export const AdvertisingExpenseSection = definePoliticalActivityExpenseSection(
  "expenses.advertisingExpenses",
  "宣伝事業費",
);

export type FundraisingPartyExpenseTransaction = BaseExpenseTransaction;
export type FundraisingPartyExpenseSection = PoliticalActivityExpenseSection;
export const FundraisingPartyExpenseSection = definePoliticalActivityExpenseSection(
  "expenses.fundraisingPartyExpenses",
  "政治資金パーティー開催事業費",
);

export type OtherBusinessExpenseTransaction = BaseExpenseTransaction;
export type OtherBusinessExpenseSection = PoliticalActivityExpenseSection;
export const OtherBusinessExpenseSection = definePoliticalActivityExpenseSection(
  "expenses.otherBusinessExpenses",
  "その他の事業費",
);

export type ResearchExpenseTransaction = BaseExpenseTransaction;
export type ResearchExpenseSection = PoliticalActivityExpenseSection;
export const ResearchExpenseSection = definePoliticalActivityExpenseSection(
  "expenses.researchExpenses",
  "調査研究費",
);

export type DonationGrantExpenseTransaction = BaseExpenseTransaction;
export type DonationGrantExpenseSection = PoliticalActivityExpenseSection;
export const DonationGrantExpenseSection = definePoliticalActivityExpenseSection(
  "expenses.donationGrantExpenses",
  "寄附・交付金",
);

export type OtherPoliticalExpenseTransaction = BaseExpenseTransaction;
export type OtherPoliticalExpenseSection = PoliticalActivityExpenseSection;
export const OtherPoliticalExpenseSection = definePoliticalActivityExpenseSection(
  "expenses.otherPoliticalExpenses",
  "その他の経費",
);

export type PersonnelExpenseTransaction = BaseExpenseTransaction;
export const PersonnelExpenseSection = {
  fromTransactions: (transactions: PersonnelExpenseTransaction[]): PersonnelExpenseSection => {
    return { totalAmount: transactions.reduce((sum, tx) => sum + resolveAmount(tx), 0) };
  },

  shouldOutputSheet: (_section: PersonnelExpenseSection): boolean => {
    return false;
  },
} as const;

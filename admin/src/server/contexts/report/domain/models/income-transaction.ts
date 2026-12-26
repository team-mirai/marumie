import {
  resolveIncomeAmount,
  sanitizeText,
  buildBikou,
  isAboveThreshold,
  TEN_MAN_THRESHOLD,
} from "@/server/contexts/report/domain/models/transaction-utils";
import {
  type ValidationError,
  ValidationErrorCode,
} from "@/server/contexts/report/domain/types/validation";

interface BaseIncomeTransaction {
  transactionNo: string;
  friendlyCategory: string | null;
  label: string | null;
  description: string | null;
  memo: string | null;
  debitAmount: number;
  creditAmount: number;
}

export interface BusinessIncomeTransaction extends BaseIncomeTransaction {}

export interface LoanIncomeTransaction extends BaseIncomeTransaction {
  transactionDate: Date;
  counterpartName: string;
  counterpartAddress: string;
}

export interface GrantIncomeTransaction extends BaseIncomeTransaction {
  transactionDate: Date;
  counterpartName: string;
  counterpartAddress: string;
}

export interface OtherIncomeTransaction extends BaseIncomeTransaction {}

export interface BusinessIncomeRow {
  ichirenNo: string;
  gigyouSyurui: string;
  kingaku: number;
  bikou?: string;
}

export interface BusinessIncomeSection {
  totalAmount: number;
  rows: BusinessIncomeRow[];
}

export interface LoanIncomeRow {
  ichirenNo: string;
  kariiresaki: string;
  kingaku: number;
  bikou?: string;
}

export interface LoanIncomeSection {
  totalAmount: number;
  rows: LoanIncomeRow[];
}

export interface GrantIncomeRow {
  ichirenNo: string;
  honsibuNm: string;
  kingaku: number;
  dt: Date;
  jimuAdr: string;
  bikou?: string;
}

export interface GrantIncomeSection {
  totalAmount: number;
  rows: GrantIncomeRow[];
}

export interface OtherIncomeRow {
  ichirenNo: string;
  tekiyou: string;
  kingaku: number;
  bikou?: string;
}

export interface OtherIncomeSection {
  totalAmount: number;
  underThresholdAmount: number;
  rows: OtherIncomeRow[];
}

export const BusinessIncomeTransaction = {
  resolveAmount: (tx: BusinessIncomeTransaction): number => {
    return resolveIncomeAmount(tx.debitAmount, tx.creditAmount);
  },

  getGigyouSyurui: (tx: BusinessIncomeTransaction): string => {
    return sanitizeText(tx.friendlyCategory, 200);
  },

  getBikou: (tx: BusinessIncomeTransaction): string => {
    return buildBikou(tx.transactionNo, tx.memo, 160, 200);
  },

  toRow: (tx: BusinessIncomeTransaction, index: number): BusinessIncomeRow => {
    return {
      ichirenNo: (index + 1).toString(),
      gigyouSyurui: BusinessIncomeTransaction.getGigyouSyurui(tx),
      kingaku: Math.round(BusinessIncomeTransaction.resolveAmount(tx)),
      bikou: BusinessIncomeTransaction.getBikou(tx),
    };
  },
} as const;

export const LoanIncomeTransaction = {
  resolveAmount: (tx: LoanIncomeTransaction): number => {
    return resolveIncomeAmount(tx.debitAmount, tx.creditAmount);
  },

  getKariiresaki: (tx: LoanIncomeTransaction): string => {
    return sanitizeText(tx.counterpartName, 200);
  },

  getBikou: (tx: LoanIncomeTransaction): string => {
    return buildBikou(tx.transactionNo, tx.memo, 160, 200);
  },

  toRow: (tx: LoanIncomeTransaction, index: number): LoanIncomeRow => {
    return {
      ichirenNo: (index + 1).toString(),
      kariiresaki: LoanIncomeTransaction.getKariiresaki(tx),
      kingaku: Math.round(LoanIncomeTransaction.resolveAmount(tx)),
      bikou: LoanIncomeTransaction.getBikou(tx),
    };
  },
} as const;

export const GrantIncomeTransaction = {
  resolveAmount: (tx: GrantIncomeTransaction): number => {
    return resolveIncomeAmount(tx.debitAmount, tx.creditAmount);
  },

  getHonsibuNm: (tx: GrantIncomeTransaction): string => {
    return sanitizeText(tx.counterpartName, 120);
  },

  getJimuAdr: (tx: GrantIncomeTransaction): string => {
    return sanitizeText(tx.counterpartAddress, 80);
  },

  getBikou: (tx: GrantIncomeTransaction): string => {
    return buildBikou(tx.transactionNo, tx.memo, 160, 200);
  },

  toRow: (tx: GrantIncomeTransaction, index: number): GrantIncomeRow => {
    return {
      ichirenNo: (index + 1).toString(),
      honsibuNm: GrantIncomeTransaction.getHonsibuNm(tx),
      kingaku: Math.round(GrantIncomeTransaction.resolveAmount(tx)),
      dt: tx.transactionDate,
      jimuAdr: GrantIncomeTransaction.getJimuAdr(tx),
      bikou: GrantIncomeTransaction.getBikou(tx),
    };
  },
} as const;

export const OtherIncomeTransaction = {
  resolveAmount: (tx: OtherIncomeTransaction): number => {
    return resolveIncomeAmount(tx.debitAmount, tx.creditAmount);
  },

  getTekiyou: (tx: OtherIncomeTransaction): string => {
    return sanitizeText(tx.friendlyCategory, 200);
  },

  getBikou: (tx: OtherIncomeTransaction): string => {
    return buildBikou(tx.transactionNo, tx.memo, 160, 200);
  },

  isAboveThreshold: (tx: OtherIncomeTransaction): boolean => {
    return isAboveThreshold(OtherIncomeTransaction.resolveAmount(tx), TEN_MAN_THRESHOLD);
  },

  toRow: (tx: OtherIncomeTransaction, index: number): OtherIncomeRow => {
    return {
      ichirenNo: (index + 1).toString(),
      tekiyou: OtherIncomeTransaction.getTekiyou(tx),
      kingaku: Math.round(OtherIncomeTransaction.resolveAmount(tx)),
      bikou: OtherIncomeTransaction.getBikou(tx),
    };
  },
} as const;

export const BusinessIncomeSection = {
  fromTransactions: (transactions: BusinessIncomeTransaction[]): BusinessIncomeSection => {
    const totalAmount = transactions.reduce(
      (sum, tx) => sum + BusinessIncomeTransaction.resolveAmount(tx),
      0,
    );

    const rows = transactions.map((tx, index) => BusinessIncomeTransaction.toRow(tx, index));

    return { totalAmount, rows };
  },

  shouldOutputSheet: (section: BusinessIncomeSection): boolean => {
    return section.rows.length > 0 || section.totalAmount > 0;
  },

  validate: (section: BusinessIncomeSection): ValidationError[] => {
    const errors: ValidationError[] = [];

    section.rows.forEach((row, index) => {
      const rowNum = index + 1;
      const basePath = `income.businessIncome.rows[${index}]`;

      if (!row.gigyouSyurui) {
        errors.push({
          path: `${basePath}.gigyouSyurui`,
          code: ValidationErrorCode.REQUIRED,
          message: `事業収入の${rowNum}行目: 事業の種類が入力されていません`,
          severity: "error",
        });
      } else if (row.gigyouSyurui.length > 200) {
        errors.push({
          path: `${basePath}.gigyouSyurui`,
          code: ValidationErrorCode.MAX_LENGTH_EXCEEDED,
          message: `事業収入の${rowNum}行目: 事業の種類は200文字以内で入力してください`,
          severity: "error",
        });
      }

      if (row.kingaku === undefined || row.kingaku === null) {
        errors.push({
          path: `${basePath}.kingaku`,
          code: ValidationErrorCode.REQUIRED,
          message: `事業収入の${rowNum}行目: 金額が入力されていません`,
          severity: "error",
        });
      } else if (row.kingaku <= 0) {
        errors.push({
          path: `${basePath}.kingaku`,
          code: ValidationErrorCode.NEGATIVE_VALUE,
          message: `事業収入の${rowNum}行目: 金額は正の整数で入力してください`,
          severity: "error",
        });
      }
    });

    return errors;
  },
} as const;

export const LoanIncomeSection = {
  fromTransactions: (transactions: LoanIncomeTransaction[]): LoanIncomeSection => {
    const totalAmount = transactions.reduce(
      (sum, tx) => sum + LoanIncomeTransaction.resolveAmount(tx),
      0,
    );

    const rows = transactions.map((tx, index) => LoanIncomeTransaction.toRow(tx, index));

    return { totalAmount, rows };
  },

  shouldOutputSheet: (section: LoanIncomeSection): boolean => {
    return section.rows.length > 0 || section.totalAmount > 0;
  },

  validate: (section: LoanIncomeSection): ValidationError[] => {
    const errors: ValidationError[] = [];

    section.rows.forEach((row, index) => {
      const rowNum = index + 1;
      const basePath = `income.loanIncome.rows[${index}]`;

      if (!row.kariiresaki) {
        errors.push({
          path: `${basePath}.kariiresaki`,
          code: ValidationErrorCode.REQUIRED,
          message: `借入金の${rowNum}行目: 借入先が入力されていません`,
          severity: "error",
        });
      } else if (row.kariiresaki.length > 200) {
        errors.push({
          path: `${basePath}.kariiresaki`,
          code: ValidationErrorCode.MAX_LENGTH_EXCEEDED,
          message: `借入金の${rowNum}行目: 借入先は200文字以内で入力してください`,
          severity: "error",
        });
      }

      if (row.kingaku === undefined || row.kingaku === null) {
        errors.push({
          path: `${basePath}.kingaku`,
          code: ValidationErrorCode.REQUIRED,
          message: `借入金の${rowNum}行目: 金額が入力されていません`,
          severity: "error",
        });
      } else if (row.kingaku <= 0) {
        errors.push({
          path: `${basePath}.kingaku`,
          code: ValidationErrorCode.NEGATIVE_VALUE,
          message: `借入金の${rowNum}行目: 金額は正の整数で入力してください`,
          severity: "error",
        });
      }
    });

    return errors;
  },
} as const;

export const GrantIncomeSection = {
  fromTransactions: (transactions: GrantIncomeTransaction[]): GrantIncomeSection => {
    const totalAmount = transactions.reduce(
      (sum, tx) => sum + GrantIncomeTransaction.resolveAmount(tx),
      0,
    );

    const rows = transactions.map((tx, index) => GrantIncomeTransaction.toRow(tx, index));

    return { totalAmount, rows };
  },

  shouldOutputSheet: (section: GrantIncomeSection): boolean => {
    return section.rows.length > 0 || section.totalAmount > 0;
  },

  validate: (section: GrantIncomeSection): ValidationError[] => {
    const errors: ValidationError[] = [];

    section.rows.forEach((row, index) => {
      const rowNum = index + 1;
      const basePath = `income.grantIncome.rows[${index}]`;

      if (!row.honsibuNm) {
        errors.push({
          path: `${basePath}.honsibuNm`,
          code: ValidationErrorCode.REQUIRED,
          message: `交付金の${rowNum}行目: 本支部名称が入力されていません`,
          severity: "error",
        });
      } else if (row.honsibuNm.length > 120) {
        errors.push({
          path: `${basePath}.honsibuNm`,
          code: ValidationErrorCode.MAX_LENGTH_EXCEEDED,
          message: `交付金の${rowNum}行目: 本支部名称は120文字以内で入力してください`,
          severity: "error",
        });
      }

      if (row.kingaku === undefined || row.kingaku === null) {
        errors.push({
          path: `${basePath}.kingaku`,
          code: ValidationErrorCode.REQUIRED,
          message: `交付金の${rowNum}行目: 金額が入力されていません`,
          severity: "error",
        });
      } else if (row.kingaku <= 0) {
        errors.push({
          path: `${basePath}.kingaku`,
          code: ValidationErrorCode.NEGATIVE_VALUE,
          message: `交付金の${rowNum}行目: 金額は正の整数で入力してください`,
          severity: "error",
        });
      }

      if (!row.dt) {
        errors.push({
          path: `${basePath}.dt`,
          code: ValidationErrorCode.REQUIRED,
          message: `交付金の${rowNum}行目: 年月日が入力されていません`,
          severity: "error",
        });
      }

      if (!row.jimuAdr) {
        errors.push({
          path: `${basePath}.jimuAdr`,
          code: ValidationErrorCode.REQUIRED,
          message: `交付金の${rowNum}行目: 事務所所在地が入力されていません`,
          severity: "error",
        });
      } else if (row.jimuAdr.length > 80) {
        errors.push({
          path: `${basePath}.jimuAdr`,
          code: ValidationErrorCode.MAX_LENGTH_EXCEEDED,
          message: `交付金の${rowNum}行目: 事務所所在地は80文字以内で入力してください`,
          severity: "error",
        });
      }
    });

    return errors;
  },
} as const;

export const OtherIncomeSection = {
  fromTransactions: (transactions: OtherIncomeTransaction[]): OtherIncomeSection => {
    const totalAmount = transactions.reduce(
      (sum, tx) => sum + OtherIncomeTransaction.resolveAmount(tx),
      0,
    );

    const detailedTransactions = transactions.filter((tx) =>
      OtherIncomeTransaction.isAboveThreshold(tx),
    );
    const underThresholdTransactions = transactions.filter(
      (tx) => !OtherIncomeTransaction.isAboveThreshold(tx),
    );

    const underThresholdAmount = underThresholdTransactions.reduce(
      (sum, tx) => sum + OtherIncomeTransaction.resolveAmount(tx),
      0,
    );

    const rows = detailedTransactions.map((tx, index) => OtherIncomeTransaction.toRow(tx, index));

    return { totalAmount, underThresholdAmount, rows };
  },

  shouldOutputSheet: (section: OtherIncomeSection): boolean => {
    return section.rows.length > 0 || section.totalAmount > 0;
  },

  validate: (section: OtherIncomeSection): ValidationError[] => {
    const errors: ValidationError[] = [];

    section.rows.forEach((row, index) => {
      const rowNum = index + 1;
      const basePath = `income.otherIncome.rows[${index}]`;

      if (!row.tekiyou) {
        errors.push({
          path: `${basePath}.tekiyou`,
          code: ValidationErrorCode.REQUIRED,
          message: `その他収入の${rowNum}行目: 摘要が入力されていません`,
          severity: "error",
        });
      } else if (row.tekiyou.length > 200) {
        errors.push({
          path: `${basePath}.tekiyou`,
          code: ValidationErrorCode.MAX_LENGTH_EXCEEDED,
          message: `その他収入の${rowNum}行目: 摘要は200文字以内で入力してください`,
          severity: "error",
        });
      }

      if (row.kingaku === undefined || row.kingaku === null) {
        errors.push({
          path: `${basePath}.kingaku`,
          code: ValidationErrorCode.REQUIRED,
          message: `その他収入の${rowNum}行目: 金額が入力されていません`,
          severity: "error",
        });
      } else if (row.kingaku <= 0) {
        errors.push({
          path: `${basePath}.kingaku`,
          code: ValidationErrorCode.NEGATIVE_VALUE,
          message: `その他収入の${rowNum}行目: 金額は正の整数で入力してください`,
          severity: "error",
        });
      }
    });

    return errors;
  },
} as const;

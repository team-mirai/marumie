import {
  resolveIncomeAmount,
  sanitizeText,
  buildBikou,
} from "@/server/contexts/report/domain/models/transaction-utils";
import {
  type ValidationError,
  ValidationErrorCode,
} from "@/server/contexts/report/domain/types/validation";

export interface PersonalDonationTransaction {
  transactionNo: string;
  transactionDate: Date;
  debitAmount: number;
  creditAmount: number;
  memo: string | null;
  donorId: string | null;
  donorName: string;
  donorAddress: string;
  donorOccupation: string;
}

// why: コード値は様式その7 の ROWKBN・ZEIGAKUKOUJYO で決まっている
const ROWKBN = { DETAIL: "0", SUBTOTAL: "1" } as const;
const ZEIGAKUKOUJYO = { NOT_REQUIRED: "0" } as const;

export interface PersonalDonationRow {
  ichirenNo: string;
  kifusyaNm: string;
  kingaku: number;
  dt: Date | null;
  adr: string;
  syokugyo: string;
  bikou?: string;
  seqNo?: string;
  zeigakukoujyo: string;
  rowkbn: string;
}

export interface PersonalDonationSection {
  totalAmount: number;
  sonotaGk: number;
  rows: PersonalDonationRow[];
}

// why: 様式その7 は、同一の者からの寄附が年間 5 万円を超えるときに明細の記載を求める
export const DONATION_DETAIL_THRESHOLD = 50000;

export const PersonalDonationTransaction = {
  resolveAmount: (tx: PersonalDonationTransaction): number => {
    return resolveIncomeAmount(tx.debitAmount, tx.creditAmount);
  },

  getKifusyaNm: (tx: PersonalDonationTransaction): string => {
    return sanitizeText(tx.donorName, 120);
  },

  getAdr: (tx: PersonalDonationTransaction): string => {
    return sanitizeText(tx.donorAddress, 120);
  },

  getSyokugyo: (tx: PersonalDonationTransaction): string => {
    return sanitizeText(tx.donorOccupation, 50);
  },

  getBikou: (tx: PersonalDonationTransaction): string => {
    return buildBikou(tx.transactionNo, tx.memo, 70, 100);
  },

  toRow: (tx: PersonalDonationTransaction, index: number): PersonalDonationRow => {
    return {
      ichirenNo: (index + 1).toString(),
      kifusyaNm: PersonalDonationTransaction.getKifusyaNm(tx),
      kingaku: Math.round(PersonalDonationTransaction.resolveAmount(tx)),
      dt: tx.transactionDate,
      adr: PersonalDonationTransaction.getAdr(tx),
      syokugyo: PersonalDonationTransaction.getSyokugyo(tx),
      bikou: PersonalDonationTransaction.getBikou(tx),
      zeigakukoujyo: ZEIGAKUKOUJYO.NOT_REQUIRED,
      rowkbn: ROWKBN.DETAIL,
    };
  },
} as const;

interface DonorGroup {
  donorId: string;
  transactions: PersonalDonationTransaction[];
  total: number;
  firstDate: Date;
}

export const PersonalDonationSection = {
  groupByDonorId: (
    transactions: PersonalDonationTransaction[],
  ): Map<string, PersonalDonationTransaction[]> => {
    const groups = new Map<string, PersonalDonationTransaction[]>();

    transactions.forEach((tx, index) => {
      const key = tx.donorId ?? `__unassigned_${index}`;
      const existing = groups.get(key) ?? [];
      existing.push(tx);
      groups.set(key, existing);
    });

    return groups;
  },

  calculateGroupTotal: (transactions: PersonalDonationTransaction[]): number => {
    return transactions.reduce((sum, tx) => sum + PersonalDonationTransaction.resolveAmount(tx), 0);
  },

  getFirstTransactionDate: (transactions: PersonalDonationTransaction[]): Date => {
    if (transactions.length === 0) {
      throw new Error("Cannot get first transaction date from empty array");
    }
    return transactions
      .map((tx) => tx.transactionDate)
      .reduce((min, date) => (date < min ? date : min));
  },

  partitionGroupsByThreshold: (
    groups: Map<string, PersonalDonationTransaction[]>,
  ): { targetGroups: DonorGroup[]; sonotaGk: number } => {
    const targetGroups: DonorGroup[] = [];
    let sonotaGk = 0;

    for (const [donorId, groupTransactions] of groups) {
      const groupTotal = PersonalDonationSection.calculateGroupTotal(groupTransactions);

      if (groupTotal > DONATION_DETAIL_THRESHOLD) {
        targetGroups.push({
          donorId,
          transactions: groupTransactions,
          total: groupTotal,
          firstDate: PersonalDonationSection.getFirstTransactionDate(groupTransactions),
        });
      } else {
        sonotaGk += groupTotal;
      }
    }

    return { targetGroups, sonotaGk };
  },

  sortTransactionsByDate: (
    transactions: PersonalDonationTransaction[],
  ): PersonalDonationTransaction[] => {
    return [...transactions].sort(
      (a, b) => a.transactionDate.getTime() - b.transactionDate.getTime(),
    );
  },

  createRowsForGroup: (group: DonorGroup, seqNo: number): PersonalDonationRow[] => {
    const sortedTransactions = PersonalDonationSection.sortTransactionsByDate(group.transactions);

    const detailRows: PersonalDonationRow[] = sortedTransactions.map((tx) => ({
      ichirenNo: "",
      kifusyaNm: PersonalDonationTransaction.getKifusyaNm(tx),
      kingaku: Math.round(PersonalDonationTransaction.resolveAmount(tx)),
      dt: tx.transactionDate,
      adr: PersonalDonationTransaction.getAdr(tx),
      syokugyo: PersonalDonationTransaction.getSyokugyo(tx),
      bikou: PersonalDonationTransaction.getBikou(tx),
      seqNo: seqNo.toString(),
      zeigakukoujyo: ZEIGAKUKOUJYO.NOT_REQUIRED,
      rowkbn: ROWKBN.DETAIL,
    }));

    if (sortedTransactions.length >= 2) {
      const sumOfRoundedDetails = detailRows.reduce((sum, row) => sum + row.kingaku, 0);
      const subtotalRow: PersonalDonationRow = {
        ichirenNo: "",
        kifusyaNm: "（小計）",
        kingaku: sumOfRoundedDetails,
        dt: null,
        adr: "",
        syokugyo: "",
        bikou: "",
        seqNo: seqNo.toString(),
        zeigakukoujyo: ZEIGAKUKOUJYO.NOT_REQUIRED,
        rowkbn: ROWKBN.SUBTOTAL,
      };
      return [...detailRows, subtotalRow];
    }

    return detailRows;
  },

  assignIchirenNo: (rows: PersonalDonationRow[]): PersonalDonationRow[] => {
    return rows.map((row, index) => ({
      ...row,
      ichirenNo: (index + 1).toString(),
    }));
  },

  fromTransactions: (transactions: PersonalDonationTransaction[]): PersonalDonationSection => {
    const totalAmount = transactions.reduce(
      (sum, tx) => sum + PersonalDonationTransaction.resolveAmount(tx),
      0,
    );

    const groups = PersonalDonationSection.groupByDonorId(transactions);

    const { targetGroups, sonotaGk } = PersonalDonationSection.partitionGroupsByThreshold(groups);

    const sortedGroups = [...targetGroups].sort(
      (a, b) => a.firstDate.getTime() - b.firstDate.getTime(),
    );

    const rowsWithoutIchirenNo = sortedGroups.flatMap((group, index) =>
      PersonalDonationSection.createRowsForGroup(group, index + 1),
    );

    const rows = PersonalDonationSection.assignIchirenNo(rowsWithoutIchirenNo);

    return {
      totalAmount,
      sonotaGk,
      rows,
    };
  },

  shouldOutputSheet: (section: PersonalDonationSection): boolean => {
    return section.rows.length > 0 || section.totalAmount > 0;
  },

  validate: (section: PersonalDonationSection): ValidationError[] => {
    const errors: ValidationError[] = [];

    section.rows.forEach((row, index) => {
      if (row.rowkbn === ROWKBN.SUBTOTAL) {
        return;
      }

      const rowNum = index + 1;
      const basePath = `donations.personalDonations.rows[${index}]`;

      if (!row.kifusyaNm) {
        errors.push({
          path: `${basePath}.kifusyaNm`,
          code: ValidationErrorCode.REQUIRED,
          message: `個人寄附の${rowNum}行目: 寄附者氏名が入力されていません`,
          severity: "error",
        });
      } else if (row.kifusyaNm.length > 120) {
        errors.push({
          path: `${basePath}.kifusyaNm`,
          code: ValidationErrorCode.MAX_LENGTH_EXCEEDED,
          message: `個人寄附の${rowNum}行目: 寄附者氏名は120文字以内で入力してください`,
          severity: "error",
        });
      }

      if (row.kingaku === undefined || row.kingaku === null) {
        errors.push({
          path: `${basePath}.kingaku`,
          code: ValidationErrorCode.REQUIRED,
          message: `個人寄附の${rowNum}行目: 金額が入力されていません`,
          severity: "error",
        });
      } else if (row.kingaku <= 0) {
        errors.push({
          path: `${basePath}.kingaku`,
          code: ValidationErrorCode.NEGATIVE_VALUE,
          message: `個人寄附の${rowNum}行目: 金額は正の整数で入力してください`,
          severity: "error",
        });
      }

      if (!row.dt) {
        errors.push({
          path: `${basePath}.dt`,
          code: ValidationErrorCode.REQUIRED,
          message: `個人寄附の${rowNum}行目: 年月日が入力されていません`,
          severity: "error",
        });
      }

      if (!row.adr) {
        errors.push({
          path: `${basePath}.adr`,
          code: ValidationErrorCode.REQUIRED,
          message: `個人寄附の${rowNum}行目: 住所が入力されていません`,
          severity: "error",
        });
      } else if (row.adr.length > 120) {
        errors.push({
          path: `${basePath}.adr`,
          code: ValidationErrorCode.MAX_LENGTH_EXCEEDED,
          message: `個人寄附の${rowNum}行目: 住所は120文字以内で入力してください`,
          severity: "error",
        });
      }

      if (!row.syokugyo) {
        errors.push({
          path: `${basePath}.syokugyo`,
          code: ValidationErrorCode.REQUIRED,
          message: `個人寄附の${rowNum}行目: 職業が入力されていません`,
          severity: "error",
        });
      } else if (row.syokugyo.length > 50) {
        errors.push({
          path: `${basePath}.syokugyo`,
          code: ValidationErrorCode.MAX_LENGTH_EXCEEDED,
          message: `個人寄附の${rowNum}行目: 職業は50文字以内で入力してください`,
          severity: "error",
        });
      }
    });

    return errors;
  },
} as const;

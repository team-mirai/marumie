import type { DonorType } from "@/server/contexts/report/domain/models/donor";

export type PreviewDonorCsvRowStatus =
  "valid" | "invalid" | "transaction_not_found" | "type_mismatch";

interface TransactionCsvBase {
  id: string;
  transactionDate: Date;
  categoryKey: string;
  friendlyCategory: string | null;
  debitAmount: number;
  creditAmount: number;
  debitPartner: string | null;
  creditPartner: string | null;
  existingDonor: {
    id: string;
    name: string;
    donorType: DonorType;
  } | null;
}

export interface TransactionForDonorCsv extends TransactionCsvBase {
  transactionNo: string;
}

export interface PreviewDonorCsvRow {
  rowNumber: number;

  transactionNo: string;
  name: string;
  donorType: DonorType | null;
  address: string | null;
  occupation: string | null;

  status: PreviewDonorCsvRowStatus;
  errors: string[];

  transaction: TransactionCsvBase | null;

  matchingDonor: {
    id: string;
    name: string;
    donorType: DonorType;
    address: string | null;
  } | null;
}

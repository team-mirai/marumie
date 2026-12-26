import type {
  TransactionWithDonor,
  TransactionWithDonorFilters,
  TransactionWithDonorResult,
  TransactionByDonorFilters,
} from "@/server/contexts/report/domain/models/transaction-with-donor";
import type { TransactionForDonorCsv } from "@/server/contexts/report/domain/models/preview-donor-csv-row";

export interface ITransactionWithDonorRepository {
  findTransactionsWithDonors(
    filters: TransactionWithDonorFilters,
  ): Promise<TransactionWithDonorResult>;

  findByDonor(filters: TransactionByDonorFilters): Promise<TransactionWithDonorResult>;

  existsById(id: bigint): Promise<boolean>;

  findExistingIds(ids: bigint[]): Promise<bigint[]>;

  findByIdWithDonor(id: bigint): Promise<TransactionWithDonor | null>;

  findByIdsWithDonor(ids: bigint[]): Promise<TransactionWithDonor[]>;

  // why: 取引No は会計ソフトが年度ごとに振り直すので、年度で絞らないと別年度の取引と取り違える
  findByTransactionNosForDonorCsv(
    transactionNos: string[],
    politicalOrganizationId: string,
    financialYear: number,
  ): Promise<TransactionForDonorCsv[]>;
}

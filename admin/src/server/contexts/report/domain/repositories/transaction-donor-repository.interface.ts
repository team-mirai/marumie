import type { PrismaTransactionClient } from "@/server/contexts/report/domain/repositories/transaction-manager.interface";

export interface TransactionDonorData {
  transactionId: bigint;
  donorId: bigint;
}

export interface ITransactionDonorRepository {
  findByTransactionId(transactionId: bigint): Promise<TransactionDonorData | null>;

  upsert(transactionId: bigint, donorId: bigint): Promise<void>;

  deleteByTransactionId(transactionId: bigint): Promise<void>;

  deleteByTransactionIds(transactionIds: bigint[]): Promise<void>;

  createMany(data: TransactionDonorData[]): Promise<void>;

  replaceMany(transactionIds: bigint[], data: TransactionDonorData[]): Promise<void>;

  bulkUpsert(
    pairs: { transactionId: bigint; donorId: bigint }[],
    tx?: PrismaTransactionClient,
  ): Promise<void>;
}

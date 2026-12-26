export interface TransactionCounterpartData {
  transactionId: bigint;
  counterpartId: bigint;
}

export interface ITransactionCounterpartRepository {
  findByTransactionId(transactionId: bigint): Promise<TransactionCounterpartData | null>;

  upsert(transactionId: bigint, counterpartId: bigint): Promise<void>;

  deleteByTransactionId(transactionId: bigint): Promise<void>;

  deleteByTransactionIds(transactionIds: bigint[]): Promise<void>;

  createMany(data: TransactionCounterpartData[]): Promise<void>;

  replaceMany(transactionIds: bigint[], data: TransactionCounterpartData[]): Promise<void>;
}

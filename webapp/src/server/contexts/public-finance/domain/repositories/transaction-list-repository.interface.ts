import type { Transaction } from "@/shared/models/transaction";
import type { TransactionFilters } from "@/types/transaction-filters";

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
}

export type TransactionListSortBy = "date" | "amount" | "signedAmount";

export interface PaginationOptions {
  page: number;
  perPage: number;
  sortBy?: TransactionListSortBy;
  order?: "asc" | "desc";
}

export interface SortOptions {
  sortBy?: "date" | "amount";
  order?: "asc" | "desc";
}

export interface ITransactionListRepository {
  findWithPagination(
    filters?: TransactionFilters,
    pagination?: PaginationOptions,
  ): Promise<PaginatedResult<Transaction>>;

  findAll(filters?: TransactionFilters, sortOptions?: SortOptions): Promise<Transaction[]>;

  getLastUpdatedAt(): Promise<Date | null>;
}

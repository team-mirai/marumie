"use client";
import "client-only";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { transactionsCategoryHref } from "@/client/lib/transactions-category-href";
import type { DisplayTransaction } from "@/server/contexts/public-finance/domain/models/display-transaction";
import { transactionSortParams, type TransactionSort } from "@/client/lib/transaction-sort";
import TransactionTable from "@/client/components/top-page/features/transactions-table/TransactionTable";
import PCPaginator from "@/client/components/top-page/features/transactions-table/PCPaginator";
import MobilePaginator from "@/client/components/top-page/features/transactions-table/MobilePaginator";
import CsvDownloadLink from "@/client/components/transactions/CsvDownloadLink";
import TransactionSortTabs from "@/client/components/transactions/TransactionSortTabs";

interface InteractiveTransactionTableProps {
  slug: string;
  year: number;
  transactions: DisplayTransaction[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
  selectedCategories?: string[];
  sort: TransactionSort;
}

export default function InteractiveTransactionTable({
  slug,
  year,
  transactions,
  total,
  page,
  perPage,
  totalPages,
  selectedCategories,
  sort,
}: InteractiveTransactionTableProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const handlePageChange = (newPage: number) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("page", newPage.toString());
    router.push(`?${params.toString()}`);
  };

  const handleSortChange = (next: TransactionSort) => {
    const params = new URLSearchParams(searchParams.toString());
    const { sort, order } = transactionSortParams(next);
    params.set("sort", sort);
    params.set("order", order);
    // why: 以前の「支出が多い順」「収入が多い順」は収入・支出だけに絞り込んでいたので、その頃の URL に filterType が残っている
    params.delete("filterType");

    params.set("page", "1");
    router.push(`?${params.toString()}`);
  };

  const handleApplyFilter = (selectedKeys: string[]) => {
    const params = new URLSearchParams(searchParams.toString());

    if (selectedKeys.length > 0) {
      params.set("categories", selectedKeys.join(","));
    } else {
      params.delete("categories");
    }

    params.set("page", "1");
    router.push(`?${params.toString()}`);
  };

  const categoryHref = (categoryKey: string) =>
    transactionsCategoryHref(pathname, new URLSearchParams(searchParams.toString()), categoryKey);

  const startItem = (page - 1) * perPage + 1;
  const endItem = Math.min(page * perPage, total);
  const rangeLabel =
    total > 0 ? `${total}件中 ${startItem}-${endItem}件を表示` : "該当する取引はありません";

  return (
    <>
      <TransactionSortTabs current={sort} onChange={handleSortChange} />

      <TransactionTable
        transactions={transactions}
        allowControl={true}
        sort={sort}
        onSortChange={handleSortChange}
        onApplyFilter={handleApplyFilter}
        selectedCategories={selectedCategories}
        categoryHref={categoryHref}
      />

      <div className="hidden min-[641px]:block py-3.5">
        <div className="flex justify-between items-center">
          <div className="flex-1"></div>

          <div className="flex justify-center">
            {total > 0 && (
              <PCPaginator
                currentPage={page}
                totalPages={totalPages}
                onPageChange={handlePageChange}
                maxVisiblePages={7}
              />
            )}
          </div>

          <div className="flex-1 flex justify-end">
            <CsvDownloadLink
              slug={slug}
              year={year}
              className="px-4 py-3 text-sm font-bold text-[#238778] bg-white hover:bg-gray-50 transition-colors cursor-pointer"
            />
          </div>
        </div>
        <div className="text-center text-sm font-medium text-[#6A7383] leading-5 tracking-[0.5%] mt-3">
          {rangeLabel}
        </div>
      </div>

      <div className="min-[641px]:hidden py-3.5">
        <div className="flex items-center justify-between">
          <div className="text-sm font-medium text-[#6A7383] leading-5 tracking-[0.5%]">
            {rangeLabel}
          </div>

          {total > 0 && (
            <MobilePaginator
              currentPage={page}
              totalPages={totalPages}
              onPageChange={handlePageChange}
            />
          )}
        </div>

        <div className="mt-3 text-right">
          <CsvDownloadLink
            slug={slug}
            year={year}
            className="text-sm font-bold text-[#238778] hover:bg-gray-50 transition-all cursor-pointer"
          />
        </div>
      </div>

      <p className="mt-4 text-xs leading-relaxed text-gray-500 text-left">
        ※人件費については、各月の人件費が確定した時点で当該月末の金額を表示しています
      </p>
    </>
  );
}

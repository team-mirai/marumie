"use client";
import "client-only";

import TransactionCategoryPill from "@/client/components/top-page/features/transactions-table/TransactionCategoryPill";
import { PL_CATEGORIES } from "@/shared/accounting/account-category";
import type { DisplayTransaction } from "@/server/contexts/public-finance/domain/models/display-transaction";
import { jstDateParts } from "@/shared/date/jst";

interface TransactionTableRowProps {
  transaction: DisplayTransaction;
  categoryHref?: (categoryKey: string) => string;
}

export default function TransactionTableRow({
  transaction,
  categoryHref,
}: TransactionTableRowProps) {
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("ja-JP", {
      style: "decimal",
      useGrouping: true,
    }).format(amount);
  };

  const formatDate = (date: string | Date) => {
    const { year, month, day } = jstDateParts(new Date(date));
    return `${year}.${month}.${day}`;
  };

  const getCategoryLabel = (transaction: DisplayTransaction) => {
    return transaction.shortLabel;
  };

  const getDisplayTitle = (transaction: DisplayTransaction) => {
    const baseTitle = transaction.friendly_category || transaction.category;
    return transaction.label ? `${baseTitle} - ${transaction.label}` : baseTitle;
  };

  const reversalBadge = transaction.isReversal ? (
    <span className="inline-block shrink-0 whitespace-nowrap rounded-[4px] bg-[#F4F8F6] px-[6px] py-px text-xs font-bold leading-[1.4] text-[#5B6470]">
      返金・取消
    </span>
  ) : null;

  const getCategoryColors = (transaction: DisplayTransaction) => {
    const isIncome = transaction.transactionType === "income";

    const mapping = PL_CATEGORIES[transaction.account];
    const color = mapping?.color;

    if (color) {
      if (isIncome) {
        return {
          fontColor: "#47474C",
          borderColor: color,
          bgColor: color,
        };
      } else {
        return {
          fontColor: color,
          borderColor: color,
          bgColor: "#FFFFFF",
        };
      }
    }

    return {
      fontColor: "#47474C",
      borderColor: "#99F6E4",
      bgColor: isIncome ? "#99F6E4" : "#FFFFFF",
    };
  };

  const isInflow =
    transaction.amount > 0 ||
    (transaction.amount === 0 && transaction.transactionType === "income");
  const categoryColors = getCategoryColors(transaction);
  const accountCategoryKey = PL_CATEGORIES[transaction.account]?.key;
  const categoryKey =
    accountCategoryKey === transaction.categoryKey ? accountCategoryKey : undefined;
  const categoryLinkHref = categoryKey && categoryHref ? categoryHref(categoryKey) : undefined;

  return (
    <tr className="w-full border-b border-[#D5DBE1]">
      <td colSpan={4} className="min-[641px]:hidden p-0">
        <div className="flex flex-col bg-white gap-1 px-0 py-2">
          <div className="flex">
            <span className="text-xs text-[#4B5563] font-normal">
              {formatDate(transaction.date)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 flex-1 items-center gap-[10px]">
              <span className="text-sm font-bold text-gray-800 leading-[1.43em]">
                {getDisplayTitle(transaction)}
              </span>
              {reversalBadge}
            </div>
            <span
              className={`text-base font-bold text-right ${
                isInflow ? "text-[#238778]" : "text-[#DC2626]"
              }`}
            >
              {isInflow ? "+" : "-"}
              {formatCurrency(Math.abs(transaction.amount))}
              <span className="text-[10px] text-gray-600 font-normal"> 円</span>
            </span>
          </div>

          <div className="flex items-center">
            <TransactionCategoryPill
              label={getCategoryLabel(transaction)}
              href={categoryLinkHref}
              colors={categoryColors}
              className="flex items-center gap-2 px-2 py-0.5 rounded-full border h-[18px]"
              labelClassName="text-xs font-medium text-left leading-[1em]"
            />
          </div>
        </div>
      </td>

      <td className="hidden min-[641px]:table-cell px-4 h-16 w-[140px]">
        <span className="leading-4 font-bold text-base text-gray-800">
          {formatDate(transaction.date)}
        </span>
      </td>

      <td className="hidden min-[641px]:table-cell pl-4 h-16 w-[160px]">
        <div className="flex justify-start items-center h-11">
          <TransactionCategoryPill
            label={getCategoryLabel(transaction)}
            href={categoryLinkHref}
            colors={categoryColors}
            className="flex flex-col justify-center items-center gap-2 px-3 rounded-full border"
            labelClassName="font-medium text-xs leading-[1.67em] text-left"
          />
        </div>
      </td>

      <td className="hidden min-[641px]:table-cell h-16">
        <div className="flex items-center gap-[10px]">
          <span className="leading-7 font-bold text-base text-gray-800">
            {getDisplayTitle(transaction)}
          </span>
          {reversalBadge}
        </div>
      </td>

      <td className="hidden min-[641px]:table-cell text-right pr-6 h-16 w-[180px]">
        <span
          className={`leading-[1em] font-bold text-xl tracking-[0.01em] ${
            isInflow ? "text-[#238778]" : "text-[#DC2626]"
          }`}
        >
          {isInflow ? "+" : "-"}
          {formatCurrency(Math.abs(transaction.amount))}
          <span className="text-[12px] text-gray-600 font-normal"> 円</span>
        </span>
      </td>
    </tr>
  );
}

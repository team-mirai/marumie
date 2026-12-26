import type { ResearchFundExpenseView } from "@/server/contexts/research-fund/domain/models/research-fund-page";

export default function ResearchFundAmount({
  row,
  className,
}: {
  row: Pick<ResearchFundExpenseView, "kind" | "amount">;
  className: string;
}) {
  const isIncome = row.kind === "grant";
  return (
    <span
      className={`whitespace-nowrap font-bold ${isIncome ? "text-[#238778]" : "text-[#DC2626]"} ${className}`}
    >
      {isIncome ? "+" : "-"}
      {row.amount.toLocaleString("ja-JP")}
      <span className="text-xs font-normal text-[#4B5563]"> 円</span>
    </span>
  );
}

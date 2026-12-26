import type { ResearchFundExpenseView } from "@/server/contexts/research-fund/domain/models/research-fund-page";

export const RESEARCH_FUND_CSV_HEADERS = [
  "日付",
  "入出金",
  "詳細の区分",
  "法律上の区分",
  "項目",
  "金額",
  "特記事項",
] as const;

function escapeCell(value: string | number): string {
  return `"${String(value).replace(/"/g, '""')}"`;
}

export function buildResearchFundCsv(expenses: readonly ResearchFundExpenseView[]): string {
  const rows = [
    RESEARCH_FUND_CSV_HEADERS.map(escapeCell).join(","),
    ...expenses.map((expense) =>
      [
        expense.date,
        expense.kind === "grant" ? "入金" : "出金",
        expense.detailed.label,
        expense.legal.label,
        expense.description,
        expense.amount,
        expense.note ?? "",
      ]
        .map(escapeCell)
        .join(","),
    ),
  ];

  return rows.join("\n");
}

export function buildResearchFundCsvFilename(slug: string, financialYear: number): string {
  return `research_fund_${slug}_${financialYear}.csv`;
}

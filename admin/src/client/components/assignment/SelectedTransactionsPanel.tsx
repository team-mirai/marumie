import type { ReactNode } from "react";
import { formatAmount, formatDate } from "@/client/lib";

interface SelectedTransactionSummary {
  id: string;
  transactionDate: Date;
  debitAmount: number;
  description: string | null;
}

interface SelectedTransactionsPanelProps {
  transactions: SelectedTransactionSummary[];
  title: string;
  footer?: ReactNode;
}

const MAX_VISIBLE = 10;

export function SelectedTransactionsPanel({
  transactions,
  title,
  footer,
}: SelectedTransactionsPanelProps) {
  const hiddenCount = transactions.length - MAX_VISIBLE;
  return (
    <div className="flex min-h-0 flex-col lg:w-1/3 lg:shrink-0">
      <p className="mb-2 text-xs font-bold text-foreground">{title}</p>

      <ul className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-border-soft">
        {transactions.slice(0, MAX_VISIBLE).map((t) => (
          <li key={t.id} className="border-b border-border-soft px-3 py-2 last:border-b-0">
            <div className="flex items-center justify-between gap-2">
              <span className="font-latin text-xs text-muted-foreground">
                {formatDate(t.transactionDate)}
              </span>
              <span className="font-latin text-[13px] font-semibold text-foreground">
                {formatAmount(t.debitAmount)}
              </span>
            </div>
            <p className="truncate text-xs text-muted-foreground">{t.description || "-"}</p>
          </li>
        ))}
        {hiddenCount > 0 && (
          <li className="px-3 py-2 text-center text-xs text-muted-foreground">
            ...他 <span className="font-latin">{hiddenCount}</span>件
          </li>
        )}
      </ul>

      {footer}
    </div>
  );
}

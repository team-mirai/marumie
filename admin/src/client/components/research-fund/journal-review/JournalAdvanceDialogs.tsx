"use client";
import { JournalOperationDialog } from "@/client/components/research-fund/journal-review/JournalOperationDialog";
import type { useJournalAdvance } from "@/client/components/research-fund/journal-review/useJournalAdvance";
import { Input, Label } from "@/client/components/ui";
import {
  earliestSettlementDate,
  summarizeUnsettledAdvances,
} from "@/server/contexts/research-fund/domain/models/advance";
import type { ReviewEntry } from "@/server/contexts/research-fund/domain/models/journal-review";

export function JournalAdvanceDialogs({
  advance,
  advancers,
  checkedEntries,
  pending,
}: {
  advance: ReturnType<typeof useJournalAdvance>;
  advancers: readonly string[];
  checkedEntries: readonly ReviewEntry[];
  pending: boolean;
}) {
  const settlementTotals = summarizeUnsettledAdvances(checkedEntries);
  const settlementMin = earliestSettlementDate(checkedEntries.map((e) => e.entryDate)) ?? "";
  return (
    <>
      <JournalOperationDialog
        open={advance.assigning}
        onOpenChange={advance.setAssigning}
        pending={pending}
        title="立替者をまとめて設定しますか？"
        description={
          <>
            選択中の{checkedEntries.length}
            件に同じ立替者を設定します。空欄のまま設定すると立替を解除します
            （調研費口座からの直接支出になります）。立替は事務所内の管理情報なので、公開ページの内容は変わりません。
          </>
        }
        confirmLabel="設定する"
        onConfirm={() => advance.assign(checkedEntries, advance.assigned)}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="assign-advanced-by">立替者</Label>
          <Input
            id="assign-advanced-by"
            list="assign-advancers"
            maxLength={255}
            disabled={pending}
            value={advance.assigned}
            placeholder="立て替えた人（空欄なら立替なし）"
            onChange={(e) => advance.setAssigned(e.target.value)}
          />
          <datalist id="assign-advancers">
            {advancers.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </div>
      </JournalOperationDialog>
      <JournalOperationDialog
        open={advance.settling}
        onOpenChange={advance.setSettling}
        pending={pending}
        title="選んだ立替を精算済にしますか？"
        description={
          <>
            選択中の{checkedEntries.length}
            件の立替を、指定した精算日で精算済にします。
            調研費口座から立替者へ移した額と、下の合計額が合っているか確認してください。
          </>
        }
        confirmLabel="精算済にする"
        confirmDisabled={advance.settledAt === ""}
        onConfirm={() => advance.settle(checkedEntries, advance.settledAt)}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="settle-date">精算日</Label>
          <Input
            id="settle-date"
            type="date"
            required
            min={settlementMin}
            max={advance.today || undefined}
            disabled={pending}
            value={advance.settledAt}
            onChange={(e) => advance.setSettledAt(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            未来の日付と、仕訳の日付（{settlementMin}
            ）より前の日付は指定できません
          </p>
        </div>
        <ul className="list-disc pl-5 text-sm">
          {settlementTotals.map((row) => (
            <li key={row.advancedBy}>
              {row.advancedBy}：
              <span className="font-latin font-bold">¥{row.total.toLocaleString("ja-JP")}</span>
              <span className="ml-1 text-muted-foreground">
                （<span className="font-latin">{row.count}</span>件）
              </span>
            </li>
          ))}
        </ul>
      </JournalOperationDialog>
    </>
  );
}

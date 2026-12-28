"use client";
import { JournalOperationDialog } from "@/client/components/research-fund/journal-review/JournalOperationDialog";
import type { useJournalStatus } from "@/client/components/research-fund/journal-review/useJournalStatus";
import type { ReviewEntry } from "@/server/contexts/research-fund/domain/models/journal-review";

export function JournalStatusDialogs({
  status,
  selected,
  checkedEntries,
  pending,
}: {
  status: ReturnType<typeof useJournalStatus>;
  selected: ReviewEntry | null;
  checkedEntries: readonly ReviewEntry[];
  pending: boolean;
}) {
  return (
    <>
      <JournalOperationDialog
        open={status.unpublishing}
        onOpenChange={status.setUnpublishing}
        pending={pending}
        title="確認済に戻しますか？"
        description={
          <>
            「{selected?.description}
            」は「調研費まる見え」の公開ページから消えます。
            修正したあと、公開画面から改めて公開してください。
          </>
        }
        confirmLabel="確認済に戻す"
        onConfirm={() => {
          if (selected) status.unpublish(selected);
        }}
      />
      <JournalOperationDialog
        open={status.discarding}
        onOpenChange={status.setDiscarding}
        pending={pending}
        title="仕訳を破棄しますか？"
        description={
          <>
            「{selected?.description}
            」を削除します。この操作は取り消せません。
          </>
        }
        confirmLabel="破棄する"
        destructive
        onConfirm={() => {
          if (selected) status.discard(selected);
        }}
      />
      <JournalOperationDialog
        open={status.discardingChecked}
        onOpenChange={status.setDiscardingChecked}
        pending={pending}
        title="選んだ仕訳を破棄しますか？"
        description={
          <>
            選択中の{checkedEntries.length}
            件の仕訳を削除します。この操作は取り消せません。
          </>
        }
        confirmLabel="破棄する"
        destructive
        onConfirm={() => status.discardMany(checkedEntries)}
      />
    </>
  );
}

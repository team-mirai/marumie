"use client";
import { JournalOperationDialog } from "@/client/components/research-fund/journal-review/JournalOperationDialog";
import type { useJournalReread } from "@/client/components/research-fund/journal-review/useJournalReread";
import { Label, Textarea } from "@/client/components/ui";
import type { ReviewEntry } from "@/server/contexts/research-fund/domain/models/journal-review";
import {
  previewReread,
  REREAD_INSTRUCTION_MAX_LENGTH,
} from "@/server/contexts/research-fund/domain/models/scan-reread";

export function JournalRereadDialog({
  reread,
  entries,
  checkedEntries,
  pending,
}: {
  reread: ReturnType<typeof useJournalReread>;
  entries: readonly ReviewEntry[];
  checkedEntries: readonly ReviewEntry[];
  pending: boolean;
}) {
  const preview = previewReread(checkedEntries, entries);
  return (
    <JournalOperationDialog
      open={reread.rereading}
      onOpenChange={reread.setRereading}
      pending={pending}
      title="LLMで読み直しますか？"
      description={
        <>
          選んだ下書きの書類を、指示を添えて読み直します。読み直しは書類ごとに行い、
          その書類から作られた下書きはすべて、読み直した結果に置き換わります（選んでいない下書きも含みます）。
          備考・特記事項や支出群への所属は引き継がれません（立替者は、その書類の下書きで 1
          種類だけなら引き継ぎます）。
        </>
      }
      confirmLabel="読み直す"
      confirmDisabled={preview.documentCount === 0 || reread.instruction.trim().length === 0}
      onConfirm={() => reread.reread(checkedEntries)}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="reread-instruction">どう読み直すか</Label>
        <Textarea
          id="reread-instruction"
          value={reread.instruction}
          maxLength={REREAD_INSTRUCTION_MAX_LENGTH}
          rows={4}
          disabled={pending}
          placeholder="例：会議室代と来客用のお茶代は異なるから、これらは別の科目として入れ直してください"
          onChange={(e) => reread.setInstruction(e.target.value)}
        />
      </div>
      <ul className="list-disc pl-5 text-sm text-muted-foreground">
        <li>
          読み直す書類：
          <span className="font-latin">{preview.documentCount}</span>
          件（作り直す下書き
          <span className="font-latin">{preview.draftCount}</span>件）
        </li>
        {preview.excludedDocumentCount > 0 && (
          <li className="text-destructive">
            確認済・公開中の仕訳を含む書類
            <span className="font-latin">{preview.excludedDocumentCount}</span>
            件は対象外です（その仕訳は消えません）
          </li>
        )}
        {preview.mixedAdvancerDocumentCount > 0 && (
          <li className="text-destructive">
            立替者が混ざっている書類
            <span className="font-latin">{preview.mixedAdvancerDocumentCount}</span>
            件は立替者を引き継げません（読み直したあとに入れ直してください）
          </li>
        )}
        {preview.withoutDocumentCount > 0 && (
          <li>
            書類の紐づかない下書き
            <span className="font-latin">{preview.withoutDocumentCount}</span>
            件は対象外です
          </li>
        )}
        <li>読み直しはスキャン画面で進み、失敗したときは元の下書きが残ります</li>
      </ul>
    </JournalOperationDialog>
  );
}

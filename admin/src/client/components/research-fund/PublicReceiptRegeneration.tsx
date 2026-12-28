"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui";
import type { DocumentMaskingRegenerationProgress } from "@/server/contexts/research-fund/domain/models/document-masking";
import { regenerateAllDocumentMaskings } from "@/server/contexts/research-fund/presentation/actions/regenerate-all-document-maskings";

export function PublicReceiptRegeneration({
  progress,
}: {
  progress: DocumentMaskingRegenerationProgress;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // why: Radix の Dialog は DialogTrigger が無いと、閉じたときにフォーカスを起動ボタンへ戻さない
  const triggerRef = useRef<HTMLButtonElement>(null);
  const refreshRef = useRef<HTMLButtonElement>(null);

  return (
    <Card>
      <CardHeader>
        <CardTitle>一括で作り直す</CardTitle>
        <CardDescription>
          全議員室・全帳簿の書類について、公開領収書（個人情報をマスクした
          PDF）をまとめて作り直します。確認済みの公開領収書も未確認に戻ります。
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <div className="flex items-baseline gap-2">
            <dt className="text-muted-foreground">作り直しの対象</dt>
            <dd>
              <span className="font-latin text-lg font-bold">{progress.targetCount}</span>件
            </dd>
          </div>
          <div className="flex items-baseline gap-2">
            <dt className="text-muted-foreground">作成待ち・作成中</dt>
            <dd>
              <span className="font-latin text-lg font-bold">{progress.remainingCount}</span>件
            </dd>
          </div>
          <div className="flex items-baseline gap-2">
            <dt className="text-muted-foreground">失敗</dt>
            <dd>
              <span className="font-latin text-lg font-bold">{progress.failedCount}</span>件
            </dd>
          </div>
        </dl>
        <p className="text-sm text-muted-foreground">
          作り直しはサーバー側で順に進むので、画面を閉じても止まりません。
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            ref={triggerRef}
            disabled={progress.targetCount === 0}
            onClick={() => {
              setError(null);
              setOpen(true);
            }}
          >
            一括で作り直す
          </Button>
          <Button ref={refreshRef} variant="outline" onClick={() => router.refresh()}>
            最新の状態にする
          </Button>
        </div>
      </CardContent>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!busy) setOpen(value);
        }}
      >
        <DialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const target = triggerRef.current?.disabled ? refreshRef.current : triggerRef.current;
            target?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              <span className="font-latin">{progress.targetCount}</span>
              件の書類の公開領収書を作り直しますか？
            </DialogTitle>
            <DialogDescription>
              全議員室・全帳簿の、作成済みと失敗の書類が対象です（作成中の書類は対象外です）。作り直しが終わるまで、その書類の公開領収書は公開に使われません。書類ごとに付けた追加の指示はそのまま使われます。
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm">
            確認済みの公開領収書
            <span className="font-latin font-bold">{progress.confirmedCount}</span>
            枚は、未確認に戻ります。
          </p>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>
              キャンセル
            </Button>
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  const result = await regenerateAllDocumentMaskings();
                  if (!result.success) {
                    setError(result.error);
                    toast.error(result.error);
                    return;
                  }
                  toast.success(`${result.requested}件の書類の作り直しを受け付けました`);
                  if (result.cacheWarning)
                    toast.warning(
                      `受け付けましたが、まる見えの更新に失敗しました: ${result.cacheWarning}`,
                    );
                  setOpen(false);
                  router.refresh();
                } catch {
                  const message = "作り直しを受け付けられませんでした。もう一度お試しください";
                  setError(message);
                  toast.error(message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "受け付け中..." : "作り直す"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

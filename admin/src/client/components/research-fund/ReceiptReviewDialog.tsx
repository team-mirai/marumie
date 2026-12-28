"use client";
import { type ReactNode, useCallback, useEffect, useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CaretDown, CaretLeft, CaretRight, Check } from "@phosphor-icons/react/dist/ssr";
import { toast } from "sonner";
import { Button, Dialog, DialogContent, DialogTitle, Input, Label } from "@/client/components/ui";
import {
  canRecreateDocumentMasking,
  DocumentMaskingRequestDialog,
} from "@/client/components/research-fund/DocumentMaskingStatus";
import { ReceiptComparison } from "@/client/components/research-fund/ReceiptComparison";
import { useResearchFundReadOnly } from "@/client/components/research-fund/ResearchFundWriteAccess";
import {
  cn,
  formatCurrency,
  formatDate,
  MASKING_REVIEW_STATE_LABELS,
  nextUnconfirmedIndex,
  type ReceiptReviewSession,
  summarizeReceiptReview,
} from "@/client/lib";
import {
  type DocumentMasking,
  MASKING_INSTRUCTION_MAX_LENGTH,
} from "@/server/contexts/research-fund/domain/models/document-masking";
import type { ReviewEntry } from "@/server/contexts/research-fund/domain/models/journal-review";
import {
  MaskingReview,
  type MaskingReviewState,
} from "@/server/contexts/research-fund/domain/models/masking-review";
import {
  type MaskingRevision,
  MaskingRevisionPolicy,
} from "@/server/contexts/research-fund/domain/models/masking-revision";
import {
  confirmDocumentMasking,
  requestDocumentMaskingRevision,
  unconfirmDocumentMasking,
} from "@/server/contexts/research-fund/presentation/actions/manage-document-masking";

const REFRESH_INTERVAL_MS = 5000;

export function ReceiptReviewDialog({
  session,
  entries,
  maskings,
  target,
  onMove,
  onClose,
}: {
  session: ReceiptReviewSession;
  entries: readonly ReviewEntry[];
  maskings: Readonly<Record<string, DocumentMasking>>;
  target: { politicianId: string; bookId: string };
  onMove: (index: number) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const readOnly = useResearchFundReadOnly();
  const [pending, startTransition] = useTransition();
  const [requesting, setRequesting] = useState(false);
  const [viewed, setViewed] = useState<string | null>(null);
  const [rejection, setRejection] = useState<{ image: string; message: string } | null>(null);
  const [editing, setEditing] = useState<{ image: string; mode: "form" | "recreate" } | null>(null);
  const [instruction, setInstruction] = useState("");
  const { documentIds, index } = session;
  const documentId = documentIds[index];
  const masking = maskings[documentId];
  const state = MaskingReview.stateOf(masking);
  const image = `${documentId}:${masking?.imageVersion ?? ""}`;
  const used = entries.filter((e) => e.documentId === documentId);
  const publicNotice = MaskingReview.publicPageNotice(
    state,
    used.some((e) => e.status === "published"),
  );
  const summary = summarizeReceiptReview(documentIds, maskings);
  const last = index === documentIds.length - 1;
  const creating = masking !== undefined && (state === "pending" || state === "running");
  const refreshing = creating || summary.revising > 0;
  const editMode = editing?.image === image ? editing.mode : null;
  const revision = state === "revising" ? null : (masking?.revision ?? null);
  const changes = revision?.outcome.kind === "applied" ? revision.outcome.changes : [];

  useEffect(() => {
    if (!refreshing) return;
    const timer = window.setInterval(() => router.refresh(), REFRESH_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [refreshing, router]);

  const markViewed = useCallback(() => setViewed(image), [image]);
  const revisionInputId = useId();

  function run(
    action: () => Promise<
      { success: true; cacheWarning: string | null } | { success: false; error: string }
    >,
  ) {
    return new Promise<boolean>((resolve) => {
      setRejection(null);
      startTransition(async () => {
        try {
          const result = await action();
          if (!result.success) setRejection({ image, message: result.error });
          else if (result.cacheWarning)
            toast.warning(`記録しましたが、まる見えの更新に失敗しました: ${result.cacheWarning}`);
          resolve(result.success);
        } catch {
          toast.error("通信に失敗しました。再度お試しください");
          resolve(false);
        }
      });
    });
  }
  async function confirm() {
    if (!masking) return;
    const confirmed = await run(() =>
      confirmDocumentMasking(target.politicianId, target.bookId, documentId, masking.imageVersion),
    );
    if (confirmed && !last) onMove(index + 1);
  }
  function startEditing() {
    if (!masking) return;
    setRejection(null);
    setInstruction("");
    setEditing({
      image,
      mode: MaskingRevisionPolicy.needsRecreation(masking) ? "recreate" : "form",
    });
  }
  function stopEditing() {
    setEditing(null);
    setInstruction("");
  }
  async function revise() {
    if (!masking) return;
    const requested = await run(() =>
      requestDocumentMaskingRevision(
        target.politicianId,
        target.bookId,
        documentId,
        masking.imageVersion,
        instruction,
      ),
    );
    if (!requested) return;
    stopEditing();
    if (!last) onMove(index + 1);
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        onEscapeKeyDown={(event) => {
          if (editMode === null) return;
          event.preventDefault();
          if (!pending) stopEditing();
        }}
        className="flex h-[94vh] w-[min(1440px,96vw)] max-w-none flex-col gap-2.5 p-4 sm:max-w-none"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pr-8">
          <DialogTitle className="text-sm font-bold">領収書の確認</DialogTitle>
          <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
            {used[0] && (
              <>
                <span className="font-latin">{used[0].entryDate.replaceAll("-", ".")}</span>{" "}
                <span className="font-bold text-foreground">{used[0].description}</span>{" "}
                <span className="font-latin">{formatCurrency(used[0].amount)}</span>
                {used.length > 1 && `（ほか ${used.length - 1} 件の仕訳で使用）`}
              </>
            )}
          </p>
          <div className="flex items-center gap-3 text-xs">
            {summary.unconfirmed > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={pending}
                title="次の未確認へ移ります"
                onClick={() => {
                  const next = nextUnconfirmedIndex(session, maskings);
                  if (next !== null) onMove(next);
                }}
              >
                <span>
                  未確認 残り <span className="font-latin">{summary.unconfirmed}</span> 枚
                </span>
              </Button>
            ) : (
              summary.confirmed > 0 && (
                <span className="font-bold text-primary-active">すべて確認済み</span>
              )
            )}
            {summary.revising > 0 && (
              <span className="text-accent-foreground">
                修正中 <span className="font-latin">{summary.revising}</span> 枚
              </span>
            )}
            {summary.unavailable > 0 && (
              <span className="text-muted-foreground">
                公開領収書がまだ無いもの <span className="font-latin">{summary.unavailable}</span>{" "}
                枚
              </span>
            )}
          </div>
        </div>
        {publicNotice && (
          <p
            role="status"
            className={cn(
              "rounded-md border px-2.5 py-1.5 text-xs font-bold",
              state === "confirmed"
                ? "border-primary-active bg-accent text-accent-foreground"
                : "border-destructive bg-destructive-hover text-destructive",
            )}
          >
            {publicNotice}
          </p>
        )}
        <MaskingPolicyNote />
        <ReceiptComparison
          key={image}
          target={target}
          documentId={documentId}
          masking={masking}
          onViewed={markViewed}
          maskedNote={state === "revising" ? "修正中・修正前を表示" : null}
          changes={changes}
          unavailable={
            MaskingReview.isReviewable(state) || state === "revising" ? null : (
              <UnavailableReason
                state={state}
                error={masking?.error ?? null}
                action={
                  state === "failed" &&
                  canRecreateDocumentMasking(masking) && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={readOnly}
                      onClick={() => setRequesting(true)}
                    >
                      再作成する
                    </Button>
                  )
                }
              />
            )
          }
        />
        {revision !== null && <RevisionResult revision={revision} state={state} />}
        {rejection?.image === image && (
          <div role="alert" className="flex items-center gap-3 text-sm text-destructive">
            <p>{rejection.message}</p>
            <Button type="button" variant="outline" size="xs" onClick={() => router.refresh()}>
              読み直す
            </Button>
          </div>
        )}
        {editMode === "form" ? (
          <form
            className="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void revise();
            }}
          >
            <Label htmlFor={revisionInputId} className="shrink-0">
              修正内容
            </Label>
            <Input
              id={revisionInputId}
              autoFocus
              value={instruction}
              disabled={pending}
              maxLength={MASKING_INSTRUCTION_MAX_LENGTH}
              placeholder="例：宿泊者の住所をマスクする。合計金額のマスクを解除する"
              onChange={(event) => setInstruction(event.target.value)}
              className="min-w-0 flex-1"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={stopEditing}
            >
              キャンセル
            </Button>
            <Button
              type="submit"
              size="sm"
              className="w-44"
              disabled={pending || instruction.trim() === ""}
            >
              {last ? "修正する" : "修正して次へ"}
            </Button>
          </form>
        ) : editMode === "recreate" ? (
          <div className="flex flex-wrap items-center justify-end gap-3">
            <p role="alert" className="mr-auto text-sm text-destructive">
              {MaskingRevisionPolicy.regionsMissingMessage}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={stopEditing}>
              キャンセル
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={readOnly}
              onClick={() => {
                stopEditing();
                setRequesting(true);
              }}
            >
              作り直す
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-3">
            {state === "confirmed" && masking?.confirmation && (
              <div className="mr-auto flex min-w-0 items-center gap-3 text-xs text-muted-foreground">
                <span className="truncate">
                  {masking.confirmation.confirmedBy ?? "削除された利用者"}が
                  <span className="font-latin">{formatDate(masking.confirmation.confirmedAt)}</span>
                  に確認
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pending || readOnly}
                  onClick={() =>
                    run(() =>
                      unconfirmDocumentMasking(target.politicianId, target.bookId, documentId),
                    )
                  }
                >
                  未確認に戻す
                </Button>
              </div>
            )}
            {state === "unconfirmed" && viewed !== image && (
              <p className="mr-auto text-xs text-muted-foreground">
                最後のページまで見ると、確認済みにできます
              </p>
            )}
            {MaskingRevisionPolicy.canRevise(masking) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={pending || readOnly}
                onClick={startEditing}
              >
                マスク箇所を修正する
              </Button>
            )}
            <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="前の領収書"
                disabled={pending || index === 0}
                onClick={() => onMove(index - 1)}
              >
                <CaretLeft aria-hidden />
              </Button>
              <span className="min-w-20 text-center font-latin text-xs">
                {index + 1} / {documentIds.length}
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="次の領収書"
                disabled={pending || last}
                onClick={() => onMove(index + 1)}
              >
                <CaretRight aria-hidden />
              </Button>
            </div>
            <div className="flex h-8 w-44 shrink-0 items-center justify-center">
              {state === "confirmed" ? (
                <span className="inline-flex items-center gap-1 text-sm font-bold text-primary-active">
                  <Check aria-hidden weight="bold" className="size-4" />
                  確認済み
                </span>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  className="w-full"
                  disabled={pending || readOnly || state !== "unconfirmed" || viewed !== image}
                  onClick={confirm}
                >
                  {last ? "確認済みにする" : "確認済みにして次へ"}
                </Button>
              )}
            </div>
          </div>
        )}
        <DocumentMaskingRequestDialog
          target={target}
          documentId={documentId}
          masking={masking}
          open={requesting}
          onOpenChange={setRequesting}
        />
      </DialogContent>
    </Dialog>
  );
}

function RevisionResult({
  revision,
  state,
}: {
  revision: MaskingRevision;
  state: MaskingReviewState;
}) {
  const { outcome } = revision;
  return (
    <section
      aria-label="マスク箇所の修正"
      className="flex flex-col gap-1 rounded-md border border-border-soft px-2.5 py-1.5 text-xs"
    >
      <div className="flex flex-wrap items-center gap-2">
        {outcome.kind === "applied" && state === "unconfirmed" && (
          <span className="rounded-full border border-destructive px-2.5 py-0.5 text-[11px] font-medium text-destructive">
            修正済み・再確認
          </span>
        )}
        <p className="min-w-0 break-words">
          <span className="font-bold">伝えた内容</span> {revision.instruction}
        </p>
      </div>
      {outcome.kind === "applied" && (
        <ul className="flex flex-wrap gap-x-3">
          {outcome.changes.map((change, index) => (
            <li key={`${index}:${change.action}`}>
              {MaskingRevisionPolicy.describeChange(change)}
            </li>
          ))}
        </ul>
      )}
      {outcome.kind === "unresolved" && (
        <p className="text-destructive">{MaskingRevisionPolicy.unresolvedMessage}</p>
      )}
      {outcome.kind === "failed" && (
        <p className="text-destructive">
          修正に失敗しました（{outcome.reason}）。前の公開領収書のままです。もう一度修正できます
        </p>
      )}
    </section>
  );
}

function UnavailableReason({
  state,
  error,
  action,
}: {
  state: Exclude<MaskingReviewState, "confirmed" | "unconfirmed">;
  error: string | null;
  action: ReactNode;
}) {
  if (state !== "failed")
    return <p className="text-muted-foreground">{MASKING_REVIEW_STATE_LABELS[state]}</p>;
  return (
    <>
      <p className="text-destructive">作成に失敗しました（{error ?? "理由は不明です"}）</p>
      {action}
    </>
  );
}

const MASKING_POLICY = [
  {
    term: "マスクするもの",
    description:
      "個人情報の特定につながりうる情報：自宅の住所・周辺の地名、電話番号、メール・ID、カード・口座番号、予約・顧客番号、取引先社員の氏名",
  },
  {
    term: "マスクしないもの",
    description:
      "個人情報の特定につながらないすべての情報：金額、日付、店名・品目、会社や議員会館の住所・電話番号、口座残高など",
  },
];

function MaskingPolicyNote() {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  return (
    <section className="rounded-md border border-border-soft text-xs">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen(!open)}
          className="flex w-full cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 font-bold outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <CaretDown aria-hidden className={cn("size-3", !open && "-rotate-90")} />
          マスクのポリシー
        </button>
      </h3>
      <dl id={contentId} hidden={!open} className="space-y-1 px-2.5 pb-2">
        {MASKING_POLICY.map(({ term, description }) => (
          <div key={term}>
            <dt className="inline font-bold">{term}</dt> <dd className="inline">{description}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

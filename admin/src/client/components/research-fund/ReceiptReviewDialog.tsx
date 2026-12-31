"use client";
import {
  Fragment,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import {
  CaretDown,
  CaretLeft,
  CaretRight,
  CaretUp,
  Check,
  CheckCircle,
  CircleNotch,
  Clock,
  Link as LinkIcon,
  WarningCircle,
} from "@phosphor-icons/react/dist/ssr";
import { toast } from "sonner";
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Label,
  Textarea,
} from "@/client/components/ui";
import {
  canRecreateDocumentMasking,
  DocumentMaskingRequestDialog,
} from "@/client/components/research-fund/DocumentMaskingStatus";
import { ReceiptComparison } from "@/client/components/research-fund/ReceiptComparison";
import { useResearchFundReadOnly } from "@/client/components/research-fund/ResearchFundWriteAccess";
import {
  cn,
  DocumentPageCache,
  formatCurrency,
  formatDate,
  isCreatingAnyReceipt,
  MASKING_REVIEW_STATE_LABELS,
  nextUnconfirmedIndex,
  planReceiptPages,
  type ReceiptLink,
  receiptLinkUrl,
  type ReceiptReviewSession,
  showReceiptLinkInAddressBar,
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

interface ReceiptPaging {
  image: string;
  page: number;
  pageCount: number;
  startPage: number;
}

export function ReceiptReviewDialog({
  session,
  entries,
  maskings,
  payeeNames,
  target,
  onMove,
  onClose,
}: {
  session: ReceiptReviewSession;
  entries: readonly ReviewEntry[];
  maskings: Readonly<Record<string, DocumentMasking>>;
  payeeNames: ReadonlyMap<string, string>;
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
  const regenerating = masking !== undefined && MaskingReview.isRegenerating(masking);
  const image = `${documentId}:${masking?.imageVersion ?? ""}`;
  const [paging, setPaging] = useState<ReceiptPaging>(() => {
    const page = session.initialPage ?? 1;
    return { image, page, pageCount: 0, startPage: page };
  });
  const used = entries.filter((e) => e.documentId === documentId);
  const publicNotice = MaskingReview.publicPageNotice(
    state,
    used.some((e) => e.status === "published"),
  );
  const summary = summarizeReceiptReview(documentIds, maskings);
  const last = index === documentIds.length - 1;
  const creating = isCreatingAnyReceipt(documentIds, maskings);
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
  const { page, pageCount, startPage } =
    paging.image === image ? paging : { page: 1, pageCount: 0, startPage: 1 };
  useEffect(() => showReceiptLinkInAddressBar({ documentId, page }), [documentId, page]);
  const [cache] = useState(() => new DocumentPageCache());
  useEffect(() => () => cache.clear(), [cache]);
  const plan = useMemo(
    () => planReceiptPages({ documentIds, index }, maskings, target, { page, pageCount }),
    [documentIds, index, maskings, target, page, pageCount],
  );
  const turnPage = (next: number) => setPaging({ image, page: next, pageCount, startPage });
  const reportPageDisplayed = useCallback(
    (displayed: number) =>
      setPaging((old) =>
        old.image === image && displayed < old.startPage ? { ...old, startPage: displayed } : old,
      ),
    [image],
  );
  const reportPageCount = useCallback(
    (count: number) =>
      setPaging((old) =>
        old.image === image
          ? { ...old, pageCount: count }
          : { image, page: 1, pageCount: count, startPage: 1 },
      ),
    [image],
  );
  const revisionInputId = useId();
  const revisionNoteId = useId();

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
    if (requested) stopEditing();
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
        className="flex h-[92vh] w-[min(1440px,96vw)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
      >
        <div className="flex h-12 shrink-0 items-center gap-4 border-b border-border-soft pr-12 pl-5">
          <DialogTitle className="whitespace-nowrap text-sm font-bold">
            領収書の個人情報マスクを確認
          </DialogTitle>
          {summary.unconfirmed > 0 ? (
            <button
              type="button"
              disabled={pending}
              title="次の未確認へ移ります"
              onClick={() => {
                const next = nextUnconfirmedIndex(session, maskings);
                if (next !== null) onMove(next);
              }}
              className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full bg-secondary px-3 py-1 text-xs font-bold outline-none focus-visible:ring-2 focus-visible:ring-ring enabled:hover:bg-accent disabled:cursor-default"
            >
              <span>
                未確認 残り <span className="font-latin">{summary.unconfirmed}</span> 枚
              </span>
              <CaretRight aria-hidden />
            </button>
          ) : (
            summary.confirmed > 0 && (
              <span className="whitespace-nowrap text-xs font-bold text-primary-active">
                すべて確認済み
              </span>
            )
          )}
          <OtherCounts revising={summary.revising} unavailable={summary.unavailable} />
          <CopyLinkButton key={`${documentId}:${page}`} link={{ documentId, page }} />
        </div>
        <MaskingPolicyNote />
        <ReceiptComparison
          key={image}
          target={target}
          documentId={documentId}
          masking={masking}
          cache={cache}
          plan={plan}
          page={page}
          pageCount={pageCount}
          onPageChange={turnPage}
          onPageCount={reportPageCount}
          onPageDisplayed={reportPageDisplayed}
          onViewed={markViewed}
          changes={changes}
          heading={
            <>
              {revision?.outcome.kind === "applied" && state === "unconfirmed" && (
                <span className="shrink-0 whitespace-nowrap rounded-full border border-border px-2.5 py-0.5 font-bold">
                  修正済み・再確認
                </span>
              )}
              {used[0] && (
                <EntrySummary entry={used[0]} count={used.length} payeeNames={payeeNames} />
              )}
            </>
          }
          notice={
            <>
              {revision !== null && <RevisionResult revision={revision} />}
              {rejection?.image === image && (
                <div
                  role="alert"
                  className="mx-5 mb-2 flex shrink-0 items-center gap-3 rounded-md bg-destructive-hover px-3 py-1.5 text-xs text-destructive"
                >
                  <p>{rejection.message}</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => router.refresh()}
                  >
                    読み直す
                  </Button>
                </div>
              )}
            </>
          }
          unavailable={
            MaskingReview.isReviewable(state) ? null : regenerating || state === "revising" ? (
              <Generating />
            ) : (
              <UnavailableReason
                state={state}
                queued={masking !== undefined}
                error={masking?.error ?? null}
                action={
                  state === "failed" &&
                  canRecreateDocumentMasking(masking) && (
                    <Button
                      type="button"
                      className="mt-2"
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
        {editMode === "form" ? (
          <form
            className="shrink-0 space-y-2 border-t-2 border-primary-active px-5 py-3"
            onSubmit={(event) => {
              event.preventDefault();
              void revise();
            }}
          >
            <div className="flex items-center gap-3 text-xs">
              <Label htmlFor={revisionInputId} className="text-xs font-bold">
                修正内容
              </Label>
              <p id={revisionNoteId} className="text-muted-foreground">
                {MaskingRevisionPolicy.emptyInstructionNote}
              </p>
              {state === "confirmed" && publicNotice !== null && (
                <p className="text-muted-foreground">{publicNotice}</p>
              )}
            </div>
            <div className="flex items-end gap-2">
              <Textarea
                id={revisionInputId}
                aria-describedby={revisionNoteId}
                autoFocus
                rows={2}
                value={instruction}
                disabled={pending}
                maxLength={MASKING_INSTRUCTION_MAX_LENGTH}
                placeholder="例：宿泊者の住所をマスクする。合計金額のマスクを解除する"
                onChange={(event) => setInstruction(event.target.value)}
                className="max-h-32 min-h-0 flex-1 text-sm"
              />
              <Button type="button" variant="outline" disabled={pending} onClick={stopEditing}>
                キャンセル
              </Button>
              <Button type="submit" disabled={pending}>
                マスクを作り直す
              </Button>
            </div>
          </form>
        ) : editMode === "recreate" ? (
          <div className="flex h-16 shrink-0 items-center gap-2 border-t border-border px-5">
            <p role="alert" className="min-w-0 flex-1 text-xs leading-relaxed text-destructive">
              {MaskingRevisionPolicy.regionsMissingMessage}
            </p>
            <Button type="button" variant="outline" onClick={stopEditing}>
              キャンセル
            </Button>
            <Button
              type="button"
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
          <div className="flex h-16 shrink-0 items-center gap-2 border-t border-border px-5">
            <div
              role="status"
              className="min-w-0 flex-1 text-xs leading-relaxed text-muted-foreground"
            >
              {state === "confirmed" && masking?.confirmation && (
                <p className="truncate">
                  <span className="font-latin">{formatDate(masking.confirmation.confirmedAt)}</span>{" "}
                  {masking.confirmation.confirmedBy ?? "削除された利用者"} が確認
                </p>
              )}
              {regenerating && <p>生成中です。完了後、この画面を更新します</p>}
              {!MaskingReview.isReviewable(state) && !regenerating && (
                <p>公開領収書の作成後に確認できます</p>
              )}
              {publicNotice !== null && (
                <p className={cn(state !== "confirmed" && "font-bold text-foreground")}>
                  {publicNotice}
                </p>
              )}
            </div>
            {state === "confirmed" && (
              <Button
                type="button"
                variant="outline"
                disabled={pending || readOnly}
                onClick={() =>
                  run(() =>
                    unconfirmDocumentMasking(target.politicianId, target.bookId, documentId),
                  )
                }
              >
                未確認に戻す
              </Button>
            )}
            {MaskingRevisionPolicy.canRevise(masking) && (
              <Button
                type="button"
                variant="outline"
                disabled={pending || readOnly}
                onClick={startEditing}
              >
                マスク箇所を修正する
              </Button>
            )}
            <div className="mx-2 flex shrink-0 items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="前の領収書"
                disabled={pending || index === 0}
                onClick={() => onMove(index - 1)}
              >
                <CaretLeft aria-hidden />
              </Button>
              <span className="min-w-14 whitespace-nowrap text-center font-latin text-xs text-muted-foreground">
                {index + 1} / {documentIds.length}
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="次の領収書"
                disabled={pending || last}
                onClick={() => onMove(index + 1)}
              >
                <CaretRight aria-hidden />
              </Button>
            </div>
            {state === "unconfirmed" && page < pageCount ? (
              <PrimaryStep disabled={pending} onClick={() => turnPage(page + 1)}>
                次のページへ
              </PrimaryStep>
            ) : state === "unconfirmed" &&
              startPage > 1 &&
              page > 1 &&
              pageCount > 0 &&
              !readOnly ? (
              <PrimaryStep disabled={pending} onClick={() => turnPage(1)}>
                1 ページ目から確認する
              </PrimaryStep>
            ) : state === "unconfirmed" && startPage === 1 && viewed === image && !readOnly ? (
              <PrimaryStep disabled={pending} onClick={confirm}>
                {last ? "確認済みにする" : "確認済みにして次へ"}
              </PrimaryStep>
            ) : (
              <StatePill state={state} regenerating={regenerating} />
            )}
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

function CopyLinkButton({ link }: { link: ReceiptLink }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(receiptLinkUrl(window.location.href, link));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("リンクをコピーできませんでした");
    }
  }
  return (
    <Button type="button" variant="outline" size="xs" className="ml-auto" onClick={copy}>
      {copied ? <Check aria-hidden /> : <LinkIcon aria-hidden />}
      <span aria-live="polite">{copied ? "コピーしました" : "リンクをコピー"}</span>
    </Button>
  );
}

function PrimaryStep({
  disabled,
  onClick,
  children,
}: {
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="w-48 border-primary-active bg-primary-active hover:border-black hover:bg-black"
    >
      {children}
    </Button>
  );
}

function StatePill({ state, regenerating }: { state: MaskingReviewState; regenerating: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-9 w-48 shrink-0 items-center justify-center gap-1.5 rounded-full text-sm font-bold",
        state === "confirmed"
          ? "bg-accent text-accent-foreground"
          : "bg-muted text-muted-foreground",
      )}
    >
      {state === "confirmed" && <CheckCircle aria-hidden weight="fill" className="size-4" />}
      {regenerating
        ? "生成中"
        : state === "failed"
          ? "作成失敗"
          : MASKING_REVIEW_STATE_LABELS[state]}
    </span>
  );
}

function OtherCounts({ revising, unavailable }: { revising: number; unavailable: number }) {
  const counts = [
    revising > 0 && `修正中 ${revising} 枚`,
    unavailable > 0 && `未作成・失敗など ${unavailable} 枚`,
  ].filter((count) => count !== false);
  if (counts.length === 0) return null;
  return (
    <span className="whitespace-nowrap text-xs text-muted-foreground">{counts.join("・")}</span>
  );
}

function EntrySummary({
  entry,
  count,
  payeeNames,
}: {
  entry: ReviewEntry;
  count: number;
  payeeNames: ReadonlyMap<string, string>;
}) {
  const payeeName =
    entry.payeeId === null ? "支払先 未設定" : (payeeNames.get(entry.payeeId) ?? "不明");
  return (
    <>
      <b className="truncate text-sm" title={entry.description}>
        {entry.description}
      </b>
      <span className="shrink-0 font-latin">{entry.entryDate.replaceAll("-", ".")}</span>
      <b className="shrink-0 font-latin">{formatCurrency(entry.amount)}</b>
      <span className="truncate text-muted-foreground" title={payeeName}>
        {payeeName}
      </span>
      {count > 1 && (
        <span className="shrink-0 whitespace-nowrap text-muted-foreground">
          ほか <span className="font-latin">{count - 1}</span> 件の仕訳で使用
        </span>
      )}
    </>
  );
}

function RevisionResult({ revision }: { revision: MaskingRevision }) {
  const { outcome } = revision;
  const applied = outcome.kind === "applied";
  const result = describeOutcome(outcome);
  return (
    <section
      aria-label="マスク箇所の修正"
      className={cn(
        "mx-5 mb-2 flex shrink-0 items-center gap-3 rounded-md px-3 py-1.5 text-xs",
        applied ? "bg-accent" : "bg-destructive-hover",
      )}
    >
      <p className="min-w-0 truncate text-muted-foreground" title={revision.instruction}>
        修正内容：{revision.instruction}
      </p>
      {result !== null && (
        <p
          className={cn("max-w-[70%] shrink-0 truncate font-bold", !applied && "text-destructive")}
          title={result}
        >
          {result}
        </p>
      )}
    </section>
  );
}

function describeOutcome(outcome: MaskingRevision["outcome"]): string | null {
  switch (outcome.kind) {
    case "applied":
      return outcome.changes.map(MaskingRevisionPolicy.describeChange).join("、");
    case "unresolved":
      return MaskingRevisionPolicy.unresolvedMessage;
    case "failed":
      return `修正に失敗しました（${outcome.reason}）。前の公開領収書のままです。もう一度修正できます`;
    case "requested":
      return null;
  }
}

function Generating() {
  return (
    <div
      role="status"
      className="flex min-h-full flex-col items-center justify-center gap-2 px-8 text-center"
    >
      <CircleNotch aria-hidden className="size-8 animate-spin text-primary" />
      <b className="text-base">生成中</b>
      <p className="text-xs text-muted-foreground">完了後、この画面に表示します</p>
    </div>
  );
}

function UnavailableReason({
  state,
  queued,
  error,
  action,
}: {
  state: "pending" | "running" | "failed";
  queued: boolean;
  error: string | null;
  action: ReactNode;
}) {
  const { icon, title, description } = {
    pending: {
      icon: <Clock aria-hidden className="size-8 text-muted-foreground" />,
      title: MASKING_REVIEW_STATE_LABELS.pending,
      description: queued ? "順番に作成します。完了後、この画面に表示します" : null,
    },
    running: {
      icon: <CircleNotch aria-hidden className="size-8 animate-spin text-primary" />,
      title: MASKING_REVIEW_STATE_LABELS.running,
      description: "完了後、この画面に表示します",
    },
    failed: {
      icon: <WarningCircle aria-hidden className="size-8 text-destructive" />,
      title: "作成に失敗しました",
      description: error ?? "理由は不明です",
    },
  }[state];
  return (
    <div
      role="status"
      className="flex min-h-full flex-col items-center justify-center gap-2 px-8 text-center"
    >
      {icon}
      <b className="text-base">{title}</b>
      {description !== null && <p className="text-xs text-muted-foreground">{description}</p>}
      {action}
    </div>
  );
}

const MASKING_POLICY = [
  {
    term: "マスクするもの",
    description: "個人情報の特定につながりうる情報",
    examples:
      "自宅の住所・周辺の地名、電話番号、メール・ID、カード・口座番号、予約・顧客番号、書類・取引の番号（発行・請求書・注文番号など）、取引先社員の氏名",
  },
  {
    term: "マスクしないもの",
    description: "個人情報の特定につながらないすべての情報",
    examples:
      "金額、日付、店名・品目、インボイスの登録番号、会社や議員会館の住所・電話番号、口座残高など",
  },
];

function MaskingPolicyNote() {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  return (
    <section className="shrink-0 border-b border-border-soft bg-background text-xs">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen(!open)}
          className="flex w-full cursor-pointer items-center gap-1.5 px-5 py-2 text-left font-bold hover:bg-secondary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          {open ? <CaretUp aria-hidden /> : <CaretDown aria-hidden />}
          マスクのポリシー
        </button>
      </h3>
      <dl
        id={contentId}
        hidden={!open}
        className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 px-5 pb-2.5 leading-relaxed"
      >
        {MASKING_POLICY.map(({ term, description, examples }) => (
          <Fragment key={term}>
            <dt className="font-bold">{term}</dt>
            <dd>
              {description}
              <span className="text-muted-foreground">：{examples}</span>
            </dd>
          </Fragment>
        ))}
      </dl>
    </section>
  );
}

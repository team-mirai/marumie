"use client";
import { useState } from "react";
import { ArrowsOut, Eye, EyeSlash, FileDashed, FileText } from "@phosphor-icons/react/dist/ssr";
import { Button } from "@/client/components/ui";
import {
  canRecreateDocumentMasking,
  DocumentMaskingRequestDialog,
} from "@/client/components/research-fund/DocumentMaskingStatus";
import {
  detailLabelClassName,
  detailRowClassName,
} from "@/client/components/research-fund/JournalPublicFields";
import { TextButton } from "@/client/components/research-fund/JournalOfficeRow";
import { MaskingReviewBadge } from "@/client/components/research-fund/MaskingReviewBadge";
import { useResearchFundReadOnly } from "@/client/components/research-fund/ResearchFundWriteAccess";
import { cn, formatDate, researchFundDocumentPageUrl } from "@/client/lib";
import type { DocumentMasking } from "@/server/contexts/research-fund/domain/models/document-masking";
import type { ReviewEntry } from "@/server/contexts/research-fund/domain/models/journal-review";
import { DocumentMaskingRegionPolicy } from "@/server/contexts/research-fund/domain/models/masking-region";
import {
  MaskingReview,
  type MaskingReviewState,
} from "@/server/contexts/research-fund/domain/models/masking-review";

type Target = { politicianId: string; bookId: string };

const frameClassName =
  "h-[74px] w-[56px] shrink-0 cursor-pointer overflow-hidden rounded-[3px] border outline-none hover:ring-2 hover:ring-ring focus-visible:ring-2 focus-visible:ring-ring";

export function JournalReceiptRow({
  entry,
  target,
  masking,
  onCompare,
}: {
  entry: ReviewEntry;
  target: Target;
  masking: DocumentMasking | undefined;
  onCompare: () => void;
}) {
  return (
    <section aria-label="領収書" className={cn(detailRowClassName, "items-start py-[5px]")}>
      <span className={cn(detailLabelClassName, "pt-1")}>領収書</span>
      {entry.documentId === null ? (
        <span className="pt-0.5 text-[13px] text-muted-foreground">書類なし</span>
      ) : (
        <PublicReceipt
          documentId={entry.documentId}
          published={entry.status === "published"}
          target={target}
          masking={masking}
          onCompare={onCompare}
        />
      )}
    </section>
  );
}

function PublicReceipt({
  documentId,
  published,
  target,
  masking,
  onCompare,
}: {
  documentId: string;
  published: boolean;
  target: Target;
  masking: DocumentMasking | undefined;
  onCompare: () => void;
}) {
  const readOnly = useResearchFundReadOnly();
  const [requesting, setRequesting] = useState(false);
  const state = MaskingReview.stateOf(masking);
  const labels = DocumentMaskingRegionPolicy.labels(masking?.regions ?? []);
  const appearsOnPublicPage = MaskingReview.appearsOnPublicPage(state);
  const AppearanceIcon = appearsOnPublicPage ? Eye : EyeSlash;
  const progress = progressNote(state, masking?.hasMaskedVersion ?? false);

  return (
    <div className="flex min-w-0 items-start gap-2.5 text-xs">
      <ReceiptThumbnail
        target={target}
        documentId={documentId}
        masking={masking}
        onCompare={onCompare}
      />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-1.5">
          <span
            title={
              state === "confirmed" && masking?.confirmation
                ? `${formatDate(masking.confirmation.confirmedAt)} ${masking.confirmation.confirmedBy ?? "削除された利用者"} が確認`
                : undefined
            }
          >
            <MaskingReviewBadge state={state} />
          </span>
          <Button type="button" variant="outline" size="xs" className="ml-auto" onClick={onCompare}>
            <ArrowsOut aria-hidden />
            拡大して比較
          </Button>
        </div>
        {MaskingReview.isReviewable(state) && masking && masking.regionCount !== null && (
          <p
            className="text-muted-foreground"
            title={labels.length > 0 ? `マスク箇所：${labels.join("、")}` : undefined}
          >
            個人情報を <span className="font-latin">{masking.regionCount}</span> 箇所マスク
          </p>
        )}
        {progress && <p className="text-muted-foreground">{progress}</p>}
        {state === "failed" && (
          <p className="flex flex-wrap gap-x-2 text-destructive">
            <span className="min-w-0 break-words">
              {masking?.error ?? "公開領収書の作成に失敗しました"}
            </span>
            {canRecreateDocumentMasking(masking) && (
              <TextButton
                className="text-destructive underline underline-offset-2"
                disabled={readOnly}
                onClick={() => setRequesting(true)}
              >
                再作成する
              </TextButton>
            )}
          </p>
        )}
        <p
          className={cn(
            "flex items-start gap-1",
            appearsOnPublicPage ? "text-accent-foreground" : "text-muted-foreground",
          )}
        >
          <AppearanceIcon aria-hidden className="mt-px size-3.5 shrink-0" />
          {MaskingReview.publicPageAppearance(state, published)}
        </p>
      </div>
      <DocumentMaskingRequestDialog
        target={target}
        documentId={documentId}
        masking={masking}
        open={requesting}
        onOpenChange={setRequesting}
      />
    </div>
  );
}

function progressNote(state: MaskingReviewState, hasMaskedVersion: boolean): string | null {
  switch (state) {
    case "revising":
      return "マスク箇所を修正しています。画像は修正前のものです";
    case "running":
      return hasMaskedVersion ? "作り直しています。画像は前のものです" : null;
    case "pending":
      return hasMaskedVersion
        ? "作り直しを待っています。画像は前のものです"
        : "自動で作られます。しばらくしてから再読み込みしてください";
    default:
      return null;
  }
}

function ReceiptThumbnail({
  target,
  documentId,
  masking,
  onCompare,
}: {
  target: Target;
  documentId: string;
  masking: DocumentMasking | undefined;
  onCompare: () => void;
}) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const url = masking?.hasMaskedVersion
    ? researchFundDocumentPageUrl(target, documentId, {
        version: "masked",
        imageVersion: masking.imageVersion,
        page: 1,
        thumbnail: true,
      })
    : null;
  if (url === null || url === brokenUrl) {
    const EmptyIcon = url === null ? FileDashed : FileText;
    return (
      <button
        type="button"
        aria-label="公開領収書を拡大して原本と見比べる"
        title={url === null ? "公開領収書はまだありません" : "縮小画像を表示できませんでした"}
        onClick={onCompare}
        className={cn(
          frameClassName,
          "flex items-center justify-center border-dashed border-subtle-foreground bg-background text-subtle-foreground",
        )}
      >
        <EmptyIcon aria-hidden className="size-5" />
      </button>
    );
  }
  return (
    <button
      type="button"
      aria-label="公開領収書を拡大して原本と見比べる"
      onClick={onCompare}
      className={cn(frameClassName, "relative border-border bg-card shadow-sm")}
    >
      <img
        key={url}
        // why: SSR した画像の読み込みがハイドレーションの前に失敗すると、onError は呼ばれない
        ref={(image) => {
          if (image?.complete && image.naturalWidth === 0) setBrokenUrl(url);
        }}
        src={url}
        alt="公開領収書の 1 ページ目"
        className="absolute top-0 left-0 h-auto w-full"
        onError={() => setBrokenUrl(url)}
      />
    </button>
  );
}

"use client";
import { useState } from "react";
import { ArrowClockwise, ArrowsOut, FileText } from "@phosphor-icons/react/dist/ssr";
import { Button } from "@/client/components/ui";
import {
  canRecreateDocumentMasking,
  DocumentMaskingRequestDialog,
} from "@/client/components/research-fund/DocumentMaskingStatus";
import {
  detailLabelClassName,
  detailRowClassName,
} from "@/client/components/research-fund/JournalPublicFields";
import { MaskingReviewBadge } from "@/client/components/research-fund/MaskingReviewBadge";
import { useResearchFundReadOnly } from "@/client/components/research-fund/ResearchFundWriteAccess";
import { cn, researchFundDocumentPageUrl } from "@/client/lib";
import type { DocumentMasking } from "@/server/contexts/research-fund/domain/models/document-masking";
import type { ReviewEntry } from "@/server/contexts/research-fund/domain/models/journal-review";
import { DocumentMaskingRegionPolicy } from "@/server/contexts/research-fund/domain/models/masking-region";
import {
  MaskingReview,
  type MaskingReviewState,
} from "@/server/contexts/research-fund/domain/models/masking-review";

type Target = { politicianId: string; bookId: string };

const frameClassName = "h-[88px] w-16 shrink-0 rounded-sm";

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
    <section
      aria-label="領収書"
      className={cn(detailRowClassName, "items-start border-b border-border-soft py-2")}
    >
      <span className={detailLabelClassName}>領収書</span>
      {entry.documentId === null ? (
        <span className="text-[12.5px] text-subtle-foreground">書類なし</span>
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
  const progress = progressNote(state, masking?.hasMaskedVersion ?? false);

  return (
    <div className="flex min-w-0 gap-2.5 text-xs">
      <ReceiptThumbnail
        target={target}
        documentId={documentId}
        masking={masking}
        onCompare={onCompare}
      />
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <MaskingReviewBadge state={state} />
          {MaskingReview.isReviewable(state) && masking && masking.regionCount !== null && (
            <span
              className="text-muted-foreground"
              title={labels.length > 0 ? `マスク箇所：${labels.join("、")}` : undefined}
            >
              個人情報を <span className="font-latin">{masking.regionCount}</span> 箇所マスク
            </span>
          )}
        </div>
        <p className="text-[11px] font-bold">
          {MaskingReview.publicPageAppearance(state, published)}
        </p>
        {progress && <p className="text-[11px] text-muted-foreground">{progress}</p>}
        {state === "failed" && (
          <p className="break-words text-destructive">
            {masking?.error ?? "公開領収書の作成に失敗しました"}
          </p>
        )}
        <div className="flex flex-wrap gap-1.5">
          <Button type="button" variant="outline" size="xs" onClick={onCompare}>
            <ArrowsOut aria-hidden />
            拡大して比較
          </Button>
          {canRecreateDocumentMasking(masking) && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={readOnly}
              onClick={() => setRequesting(true)}
            >
              <ArrowClockwise aria-hidden />
              再作成する
            </Button>
          )}
        </div>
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
  if (url === null || url === brokenUrl)
    return (
      <span
        title={url === null ? "公開領収書はまだありません" : "縮小画像を表示できませんでした"}
        className={cn(
          frameClassName,
          "flex items-center justify-center border border-dashed border-subtle-foreground text-subtle-foreground",
        )}
      >
        <FileText aria-hidden className="size-6" />
      </span>
    );
  return (
    <button
      type="button"
      aria-label="公開領収書を拡大して原本と見比べる"
      onClick={onCompare}
      className={cn(
        frameClassName,
        "cursor-zoom-in overflow-hidden border border-disabled-border bg-card outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
      )}
    >
      <img
        key={url}
        // why: SSR した画像の読み込みがハイドレーションの前に失敗すると、onError は呼ばれない
        ref={(image) => {
          if (image?.complete && image.naturalWidth === 0) setBrokenUrl(url);
        }}
        src={url}
        alt="公開領収書の 1 ページ目"
        className="size-full object-cover object-top"
        onError={() => setBrokenUrl(url)}
      />
    </button>
  );
}

"use client";
import { useRef, useState, type ReactNode, type RefObject } from "react";
import {
  ArrowClockwise,
  ArrowSquareOut,
  ArrowsLeftRight,
  ArrowsOut,
  Paperclip,
} from "@phosphor-icons/react/dist/ssr";
import { Button } from "@/client/components/ui";
import {
  canRerequestDocumentMasking,
  DocumentMaskingRequestDialog,
} from "@/client/components/research-fund/DocumentMaskingStatus";
import { MaskingReviewBadge } from "@/client/components/research-fund/MaskingReviewBadge";
import { useResearchFundReadOnly } from "@/client/components/research-fund/ResearchFundWriteAccess";
import { cn, type ResearchFundDocumentVersion, researchFundDocumentUrl } from "@/client/lib";
import type { DocumentMasking } from "@/server/contexts/research-fund/domain/models/document-masking";
import { DocumentMaskingRegionPolicy } from "@/server/contexts/research-fund/domain/models/masking-region";
import { MaskingReview } from "@/server/contexts/research-fund/domain/models/masking-review";
import { DOCUMENT_UPLOAD_MAX_SIZE_LABEL } from "@/server/contexts/research-fund/domain/models/document-upload";
import { DOCUMENT_MIME_TYPES } from "@/server/contexts/research-fund/domain/models/document-format";

const VERSION_LABELS: Record<ResearchFundDocumentVersion, string> = {
  original: "原本",
  masked: "公開領収書",
};

const newTabLinkClassName =
  "inline-flex items-center gap-0.5 rounded-sm text-[11px] font-bold whitespace-nowrap text-primary-active underline-offset-2 transition-colors duration-150 ease-out outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

const subtleButtonClassName =
  "inline-flex cursor-pointer items-center gap-0.5 rounded-sm text-[11px] whitespace-nowrap text-muted-foreground underline underline-offset-2 transition-colors duration-150 ease-out outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:text-disabled-foreground";

export function JournalDocumentPreview({
  grant,
  target,
  documentId,
  masking,
  pending = false,
  onAttach,
  onReplace,
  onCompare,
}: {
  grant: boolean;
  target: { politicianId: string; bookId: string };
  documentId: string | null;
  masking?: DocumentMasking;
  pending?: boolean;
  onAttach?: (file: File) => void;
  onReplace?: (file: File) => void;
  onCompare?: () => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  if (!grant && documentId !== null)
    return (
      <JournalDocumentPanel
        target={target}
        documentId={documentId}
        masking={masking}
        pending={pending}
        onReplace={onReplace}
        onCompare={onCompare}
      />
    );
  return (
    <div className="flex min-h-14 shrink-0 flex-col items-center justify-center gap-1.5 rounded-md border border-dashed px-3 py-2 text-center text-xs text-muted-foreground">
      {grant
        ? "支給（金額・項目名は支給の月から決まるため変更できません）"
        : "領収書なし（手動作成）"}
      {!grant && onAttach && (
        <>
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={pending}
            title={`あとから届いた領収書（JPG・PNG・PDF・1ファイル${DOCUMENT_UPLOAD_MAX_SIZE_LABEL}まで）をこの仕訳に紐づけます`}
            onClick={() => fileInput.current?.click()}
          >
            <Paperclip aria-hidden />
            領収書を紐づける
          </Button>
          <DocumentFileInput
            inputRef={fileInput}
            label="紐づける領収書ファイル"
            onSelect={onAttach}
          />
        </>
      )}
    </div>
  );
}

function DocumentFileInput({
  inputRef,
  label,
  onSelect,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  label: string;
  onSelect: (file: File) => void;
}) {
  return (
    <input
      ref={inputRef}
      type="file"
      accept={DOCUMENT_MIME_TYPES.join(",")}
      aria-label={label}
      className="hidden"
      onChange={(e) => {
        const file = e.target.files?.[0];
        // why: ブラウザは同じファイルを選び直しても change を発火しない
        e.target.value = "";
        if (file) onSelect(file);
      }}
    />
  );
}

function maskedUnavailableReason(masking: DocumentMasking | undefined): string | null {
  if (masking?.hasMaskedVersion) return null;
  switch (masking?.status ?? "pending") {
    case "running":
      return "公開領収書を作成中です。できあがると見られます";
    case "failed":
      return "公開領収書の作成に失敗したため、表示できません";
    default:
      return "公開領収書はまだ作られていません。自動で作られるので、しばらくしてから再読み込みしてください";
  }
}

function JournalDocumentPanel({
  target,
  documentId,
  masking,
  pending: busy,
  onReplace,
  onCompare,
}: {
  target: { politicianId: string; bookId: string };
  documentId: string;
  masking: DocumentMasking | undefined;
  pending: boolean;
  onReplace?: (file: File) => void;
  onCompare?: () => void;
}) {
  const readOnly = useResearchFundReadOnly();
  const replaceInput = useRef<HTMLInputElement>(null);
  const [requesting, setRequesting] = useState(false);
  const status = masking?.status ?? "pending";
  const unavailable = maskedUnavailableReason(masking);
  const urls: Record<ResearchFundDocumentVersion, string> = {
    original: researchFundDocumentUrl(target, documentId),
    masked: researchFundDocumentUrl(target, documentId, "masked"),
  };
  const maskedLabels =
    status === "succeeded" ? DocumentMaskingRegionPolicy.labels(masking?.regions ?? []) : [];
  const remaking = masking?.hasMaskedVersion && (status === "pending" || status === "running");

  function versionActions(version: ResearchFundDocumentVersion) {
    const disabled = version === "masked" && unavailable !== null;
    return disabled ? (
      <span className={cn(newTabLinkClassName, "cursor-not-allowed text-disabled-foreground")}>
        <ArrowSquareOut aria-hidden className="size-3.5" />
        新しいタブ
      </span>
    ) : (
      <a
        href={urls[version]}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${VERSION_LABELS[version]}を新しいタブで開く`}
        className={newTabLinkClassName}
      >
        <ArrowSquareOut aria-hidden className="size-3.5" />
        新しいタブ
      </a>
    );
  }

  return (
    <section
      aria-label="書類"
      className="shrink-0 overflow-hidden rounded-md border border-disabled-border text-xs"
    >
      <div className="relative h-[168px] bg-muted-foreground">
        <iframe
          key={urls.original}
          title="領収書プレビュー（原本）"
          src={urls.original}
          tabIndex={-1}
          className="size-full"
        />
        {onCompare && (
          <button
            type="button"
            aria-label="プレビューを押して原本と公開領収書を見比べる"
            onClick={onCompare}
            className="absolute inset-0 cursor-zoom-in outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          />
        )}
      </div>
      {onCompare && (
        <div className="flex justify-end border-t border-disabled-border px-2.5 py-1.5">
          <Button type="button" variant="outline" size="xs" onClick={onCompare}>
            <ArrowsOut aria-hidden />
            拡大して比較
          </Button>
        </div>
      )}
      <div className="divide-y divide-border-soft border-t border-disabled-border px-2.5">
        <DocumentVersionRow
          label="原本"
          actions={versionActions("original")}
          below={
            onReplace && (
              <p className="flex flex-wrap items-center gap-x-1.5 text-muted-foreground">
                <button
                  type="button"
                  disabled={busy || readOnly}
                  title={`別の書類ファイル（JPG・PNG・PDF・1ファイル${DOCUMENT_UPLOAD_MAX_SIZE_LABEL}まで）に差し替えます`}
                  onClick={() => replaceInput.current?.click()}
                  className={subtleButtonClassName}
                >
                  <ArrowsLeftRight aria-hidden className="size-3" />
                  書類を差し替える
                </button>
                <span className="text-[11px]">
                  （仕訳の内容と領収書等番号はそのまま。公開領収書は作り直します）
                </span>
                <DocumentFileInput
                  inputRef={replaceInput}
                  label="差し替える書類ファイル"
                  onSelect={onReplace}
                />
              </p>
            )
          }
        />
        <DocumentVersionRow
          label="公開領収書"
          status={
            <>
              <MaskingReviewBadge state={MaskingReview.stateOf(masking)} />
              {status === "succeeded" && masking && masking.regionCount !== null && (
                <span className="text-muted-foreground">
                  マスク <span className="font-latin">{masking.regionCount}</span> 箇所
                </span>
              )}
            </>
          }
          actions={versionActions("masked")}
          below={
            <>
              {maskedLabels.length > 0 && (
                <p className="text-muted-foreground">マスク箇所：{maskedLabels.join("、")}</p>
              )}
              {status === "failed" && (
                <p className="text-destructive">
                  {masking?.error ?? "公開領収書の作成に失敗しました"}
                </p>
              )}
              {unavailable !== null ? (
                <p className="text-muted-foreground">{unavailable}</p>
              ) : (
                remaking && (
                  <p className="text-muted-foreground">
                    作り直しています。できあがるまでは前の公開領収書を表示します
                  </p>
                )
              )}
              {canRerequestDocumentMasking(masking) && (
                <p className="flex flex-wrap items-center gap-x-1.5 text-muted-foreground">
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => setRequesting(true)}
                    className={subtleButtonClassName}
                  >
                    <ArrowClockwise aria-hidden className="size-3" />
                    {masking?.hasMaskedVersion ? "作り直す" : "作る"}
                  </button>
                  {masking?.hasMaskedVersion && (
                    <span className="text-[11px]">
                      （できあがると今の公開領収書は置き換わります）
                    </span>
                  )}
                </p>
              )}
            </>
          }
        />
      </div>
      <DocumentMaskingRequestDialog
        target={target}
        documentId={documentId}
        masking={masking}
        open={requesting}
        onOpenChange={setRequesting}
      />
    </section>
  );
}

function DocumentVersionRow({
  label,
  status,
  actions,
  below,
}: {
  label: string;
  status?: ReactNode;
  actions: ReactNode;
  below?: ReactNode;
}) {
  return (
    <div className="space-y-1 py-1.5">
      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <span className="font-bold">{label}</span>
          {status}
        </div>
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      </div>
      {below}
    </div>
  );
}

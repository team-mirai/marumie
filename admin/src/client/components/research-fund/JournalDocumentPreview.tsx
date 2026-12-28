"use client";
import { useRef, type RefObject } from "react";
import { ArrowsLeftRight, Paperclip } from "@phosphor-icons/react/dist/ssr";
import { Button } from "@/client/components/ui";
import { useResearchFundReadOnly } from "@/client/components/research-fund/ResearchFundWriteAccess";
import { cn, researchFundDocumentUrl } from "@/client/lib";
import { DOCUMENT_UPLOAD_MAX_SIZE_LABEL } from "@/server/contexts/research-fund/domain/models/document-upload";
import { DOCUMENT_MIME_TYPES } from "@/server/contexts/research-fund/domain/models/document-format";

const subtleButtonClassName =
  "inline-flex cursor-pointer items-center gap-0.5 rounded-sm text-[11px] whitespace-nowrap text-muted-foreground underline underline-offset-2 transition-colors duration-150 ease-out outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:text-disabled-foreground";

export function JournalDocumentPreview({
  grant,
  target,
  documentId,
  pending = false,
  onAttach,
  onReplace,
  onCompare,
}: {
  grant: boolean;
  target: { politicianId: string; bookId: string };
  documentId: string | null;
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

function JournalDocumentPanel({
  target,
  documentId,
  pending: busy,
  onReplace,
  onCompare,
}: {
  target: { politicianId: string; bookId: string };
  documentId: string;
  pending: boolean;
  onReplace?: (file: File) => void;
  onCompare?: () => void;
}) {
  const readOnly = useResearchFundReadOnly();
  const replaceInput = useRef<HTMLInputElement>(null);
  const url = researchFundDocumentUrl(target, documentId);

  return (
    <section
      aria-label="書類"
      className="shrink-0 overflow-hidden rounded-md border border-disabled-border text-xs"
    >
      <div className="relative h-[168px] bg-muted-foreground">
        <iframe
          key={url}
          title="領収書プレビュー（原本）"
          src={url}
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
      <div className="flex flex-wrap items-center gap-x-2 border-t border-disabled-border px-2.5 py-1.5">
        <span className="font-bold">原本</span>
        <span className="text-[11px] text-muted-foreground">公開ページには出ません</span>
        {onReplace && (
          <>
            <button
              type="button"
              disabled={busy || readOnly}
              title={`別の書類ファイル（JPG・PNG・PDF・1ファイル${DOCUMENT_UPLOAD_MAX_SIZE_LABEL}まで）に差し替えます。仕訳の内容と領収書等番号はそのままで、公開領収書は作り直します`}
              onClick={() => replaceInput.current?.click()}
              className={cn(subtleButtonClassName, "ml-auto")}
            >
              <ArrowsLeftRight aria-hidden className="size-3" />
              書類を差し替える
            </button>
            <DocumentFileInput
              inputRef={replaceInput}
              label="差し替える書類ファイル"
              onSelect={onReplace}
            />
          </>
        )}
      </div>
    </section>
  );
}

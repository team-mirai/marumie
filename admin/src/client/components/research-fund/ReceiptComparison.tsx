"use client";
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowSquareOut,
  CaretLeft,
  CaretRight,
  CircleNotch,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
} from "@phosphor-icons/react/dist/ssr";
import { Button } from "@/client/components/ui";
import {
  cn,
  type ResearchFundDocumentVersion,
  researchFundDocumentPageUrl,
  researchFundDocumentUrl,
} from "@/client/lib";
import type { DocumentMasking } from "@/server/contexts/research-fund/domain/models/document-masking";
import {
  type DocumentMaskingRegion,
  DocumentMaskingRegionPolicy,
} from "@/server/contexts/research-fund/domain/models/masking-region";
import {
  type MaskingRevisionChange,
  MaskingRevisionPolicy,
} from "@/server/contexts/research-fund/domain/models/masking-revision";

const ENLARGED_ZOOM = 2;

type PageImage =
  | { status: "loading" }
  | { status: "ready"; src: string; displayed: boolean }
  | { status: "error"; message: string };

const DOCUMENT_MISSING: PageImage = { status: "error", message: "書類が見つかりません" };

type LoadedPage = { url: string; attempt: number; image: PageImage; pageCount: number };

function useDocumentPage(url: string | null) {
  const [loaded, setLoaded] = useState<LoadedPage | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (url === null) return;
    const controller = new AbortController();
    let src: string | null = null;
    async function load(target: string) {
      const fail = (message: string) =>
        setLoaded((old) => ({
          url: target,
          attempt,
          image: { status: "error", message },
          pageCount: old?.pageCount ?? 0,
        }));
      try {
        const response = await fetch(target, { signal: controller.signal });
        if (!response.ok) {
          const message = await response.text();
          if (!controller.signal.aborted) fail(message);
          return;
        }
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        src = URL.createObjectURL(blob);
        setLoaded({
          url: target,
          attempt,
          image: { status: "ready", src, displayed: false },
          pageCount: Number(response.headers.get("X-Page-Count")) || 1,
        });
      } catch {
        if (!controller.signal.aborted) fail("書類を読み込めませんでした");
      }
    }
    void load(url);
    return () => {
      controller.abort();
      if (src === null) return;
      const revoked = src;
      URL.revokeObjectURL(revoked);
      setLoaded((old) =>
        old?.image.status === "ready" && old.image.src === revoked
          ? { ...old, image: { status: "loading" } }
          : old,
      );
    };
  }, [url, attempt]);
  const current = loaded !== null && loaded.url === url && loaded.attempt === attempt;
  const image: PageImage = current ? loaded.image : { status: "loading" };
  const settle = (src: string, next: PageImage) =>
    setLoaded((old) =>
      old?.image.status === "ready" && old.image.src === src ? { ...old, image: next } : old,
    );
  return {
    image,
    onDisplayed: (src: string) => settle(src, { status: "ready", src, displayed: true }),
    onBroken: (src: string) =>
      settle(src, { status: "error", message: "書類の画像を表示できませんでした" }),
    pageCount: loaded?.pageCount ?? 0,
    retry: () => setAttempt((value) => value + 1),
  };
}

export function ReceiptComparison({
  target,
  documentId,
  masking,
  page,
  onPageChange,
  onPageCount,
  heading,
  notice,
  unavailable,
  maskedNote = null,
  changes = [],
  onViewed,
}: {
  target: { politicianId: string; bookId: string };
  documentId: string;
  masking: DocumentMasking | undefined;
  page: number;
  onPageChange: (page: number) => void;
  onPageCount: (pageCount: number) => void;
  heading: ReactNode;
  notice: ReactNode;
  unavailable: ReactNode;
  maskedNote?: string | null;
  changes?: readonly MaskingRevisionChange[];
  onViewed: () => void;
}) {
  const [enlarged, setEnlarged] = useState(false);
  const zoom = enlarged ? ENLARGED_ZOOM : 1;
  const originalRef = useRef<HTMLElement>(null);
  const maskedRef = useRef<HTMLElement>(null);
  const following = useRef<HTMLElement | null>(null);
  const maskedAvailable = unavailable === null;
  const urlOf = (version: ResearchFundDocumentVersion) =>
    masking === undefined
      ? null
      : researchFundDocumentPageUrl(target, documentId, {
          version,
          imageVersion: masking.imageVersion,
          page,
        });
  const original = useDocumentPage(urlOf("original"));
  const masked = useDocumentPage(maskedAvailable ? urlOf("masked") : null);
  const pageCount = Math.max(original.pageCount, masked.pageCount);
  const sawLastPage =
    isDisplayed(original.image) && isDisplayed(masked.image) && page === pageCount;
  const regions = maskedAvailable ? (masking?.regions ?? null) : null;

  useEffect(() => {
    onPageCount(pageCount);
  }, [pageCount, onPageCount]);

  useEffect(() => {
    if (sawLastPage) onViewed();
  }, [sawLastPage, onViewed]);

  function follow(source: HTMLElement, other: HTMLElement | null) {
    if (following.current === source) {
      following.current = null;
      return;
    }
    if (other === null) return;
    const top = scaled(
      source.scrollTop,
      source.scrollHeight - source.clientHeight,
      other.scrollHeight - other.clientHeight,
    );
    const left = scaled(
      source.scrollLeft,
      source.scrollWidth - source.clientWidth,
      other.scrollWidth - other.clientWidth,
    );
    if (Math.abs(other.scrollTop - top) <= 1 && Math.abs(other.scrollLeft - left) <= 1) return;
    following.current = other;
    other.scrollTo({ top, left, behavior: "instant" });
  }

  return (
    <>
      <div className="flex h-11 shrink-0 items-center gap-3 px-5 text-xs">
        {heading}
        {pageCount > 1 && (
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-bold">
            <PageButton
              label="前のページ"
              disabled={page === 1}
              onClick={() => onPageChange(page - 1)}
            >
              <CaretLeft aria-hidden />
            </PageButton>
            <span>
              {page} / {pageCount} ページ
            </span>
            <PageButton
              label="次のページ"
              disabled={page === pageCount}
              onClick={() => onPageChange(page + 1)}
            >
              <CaretRight aria-hidden />
            </PageButton>
          </span>
        )}
        <span className="ml-auto min-w-0 truncate">
          {maskedAvailable ? describeRegions(regions) : "マスク箇所：—"}
        </span>
        <Button type="button" variant="outline" size="xs" onClick={() => setEnlarged(!enlarged)}>
          {enlarged ? <MagnifyingGlassMinus aria-hidden /> : <MagnifyingGlassPlus aria-hidden />}
          {enlarged ? "元の大きさ" : "拡大"}
        </Button>
      </div>
      {notice}
      <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-[minmax(0,1fr)] gap-3 px-5 pb-3">
        <ComparisonPane
          label="原本"
          href={researchFundDocumentUrl(target, documentId)}
          scrollRef={originalRef}
          onScroll={(source) => follow(source, maskedRef.current)}
        >
          <PageView
            label="原本"
            image={masking === undefined ? DOCUMENT_MISSING : original.image}
            zoom={zoom}
            regions={regions?.filter((region) => region.page === page) ?? []}
            changes={[]}
            onDisplayed={original.onDisplayed}
            onBroken={original.onBroken}
            onRetry={original.retry}
          />
        </ComparisonPane>
        <ComparisonPane
          label="公開領収書"
          note={maskedNote}
          published={maskedAvailable}
          href={maskedAvailable ? researchFundDocumentUrl(target, documentId, "masked") : null}
          scrollRef={maskedRef}
          onScroll={(source) => follow(source, originalRef.current)}
        >
          {maskedAvailable ? (
            <PageView
              label="公開領収書"
              image={masked.image}
              zoom={zoom}
              regions={[]}
              changes={changes.filter((change) => change.region.page === page)}
              onDisplayed={masked.onDisplayed}
              onBroken={masked.onBroken}
              onRetry={masked.retry}
            />
          ) : (
            unavailable
          )}
        </ComparisonPane>
      </div>
    </>
  );
}

function PageButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="cursor-pointer rounded p-1 outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:text-disabled-foreground"
    >
      {children}
    </button>
  );
}

function isDisplayed(image: PageImage): boolean {
  return image.status === "ready" && image.displayed;
}

function scaled(position: number, max: number, otherMax: number): number {
  return max <= 0 ? 0 : (position / max) * Math.max(0, otherMax);
}

function describeRegions(regions: readonly DocumentMaskingRegion[] | null): string {
  if (regions === null) return "マスク箇所：位置と種類が保存されていません";
  if (regions.length === 0) return "マスク箇所：なし";
  return `マスク箇所：${DocumentMaskingRegionPolicy.labels(regions).join("、")}`;
}

function ComparisonPane({
  label,
  note = null,
  published = false,
  href,
  scrollRef,
  onScroll,
  children,
}: {
  label: string;
  note?: string | null;
  published?: boolean;
  href: string | null;
  scrollRef: RefObject<HTMLElement | null>;
  onScroll: (source: HTMLElement) => void;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex min-h-0 min-w-0 flex-col overflow-hidden rounded-md border-2",
        published ? "border-primary-active" : "border-disabled-border",
      )}
    >
      <div
        className={cn(
          "flex h-8 shrink-0 items-center gap-3 px-3 text-xs",
          published ? "bg-primary-active text-white" : "bg-muted",
        )}
      >
        <b>{label}</b>
        {note !== null && <span>{note}</span>}
        {href !== null && (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${label}を新しいタブで開く`}
            className="ml-auto inline-flex items-center gap-1 rounded-sm font-medium underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-current"
          >
            新しいタブ
            <ArrowSquareOut aria-hidden />
          </a>
        )}
      </div>
      <section
        ref={scrollRef}
        aria-label={label}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: キーボードだけでもスクロールできるようにする
        tabIndex={0}
        onScroll={(event) => onScroll(event.currentTarget)}
        className="min-h-0 flex-1 overflow-auto bg-background focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        {children}
      </section>
    </div>
  );
}

function PageView({
  label,
  image,
  zoom,
  regions,
  changes,
  onDisplayed,
  onBroken,
  onRetry,
}: {
  label: string;
  image: PageImage;
  zoom: number;
  regions: readonly DocumentMaskingRegion[];
  changes: readonly MaskingRevisionChange[];
  onDisplayed: (src: string) => void;
  onBroken: (src: string) => void;
  onRetry: () => void;
}) {
  const router = useRouter();
  if (image.status === "loading")
    return (
      <Centered>
        <CircleNotch
          role="status"
          aria-label="読み込み中"
          className="size-6 animate-spin text-primary"
        />
      </Centered>
    );
  if (image.status === "error")
    return (
      <Centered>
        <p className="text-destructive">{image.message}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            onRetry();
            router.refresh();
          }}
        >
          読み直す
        </Button>
      </Centered>
    );
  return (
    <div className="min-h-full bg-[#525659] p-3" style={{ width: `${zoom * 100}%` }}>
      <div className="relative">
        <img
          src={image.src}
          alt={label}
          className="block w-full"
          onLoad={() => onDisplayed(image.src)}
          onError={() => onBroken(image.src)}
        />
        {regions.map((region, index) => (
          <span
            key={`${index}:${region.label}`}
            title={region.label}
            data-masking-region
            className="absolute bg-primary/14 outline-2 outline-offset-2 outline-primary-active"
            style={regionStyle(region)}
          />
        ))}
        {changes.map((change, index) => (
          <span
            key={`change:${index}`}
            title={MaskingRevisionPolicy.describeChange(change)}
            data-masking-change={change.action}
            className="absolute outline-2 outline-offset-2 outline-primary-active"
            style={regionStyle(change.region)}
          />
        ))}
      </div>
    </div>
  );
}

function regionStyle(region: DocumentMaskingRegion) {
  return {
    left: `${region.x * 100}%`,
    top: `${region.y * 100}%`,
    width: `${region.width * 100}%`,
    height: `${region.height * 100}%`,
  };
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full min-h-40 flex-col items-center justify-center gap-3 px-4 text-center text-sm">
      {children}
    </div>
  );
}

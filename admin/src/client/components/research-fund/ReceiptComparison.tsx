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

const ZOOMS = [1, 1.5, 2, 3];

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
  unavailable,
  maskedNote = null,
  changes = [],
  onViewed,
}: {
  target: { politicianId: string; bookId: string };
  documentId: string;
  masking: DocumentMasking | undefined;
  unavailable: ReactNode;
  maskedNote?: string | null;
  changes?: readonly MaskingRevisionChange[];
  onViewed: () => void;
}) {
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(ZOOMS[0]);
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

  const zoomIndex = ZOOMS.indexOf(zoom);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex min-h-7 flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="縮小"
            disabled={zoomIndex === 0}
            onClick={() => setZoom(ZOOMS[zoomIndex - 1])}
          >
            <MagnifyingGlassMinus aria-hidden />
          </Button>
          <span className="min-w-10 text-center font-latin">{zoom * 100}%</span>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="拡大"
            disabled={zoomIndex === ZOOMS.length - 1}
            onClick={() => setZoom(ZOOMS[zoomIndex + 1])}
          >
            <MagnifyingGlassPlus aria-hidden />
          </Button>
        </div>
        {pageCount > 1 && (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="前のページ"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              <CaretLeft aria-hidden />
            </Button>
            <span>
              ページ{" "}
              <span className="font-latin">
                {page} / {pageCount}
              </span>
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="次のページ"
              disabled={page === pageCount}
              onClick={() => setPage(page + 1)}
            >
              <CaretRight aria-hidden />
            </Button>
          </div>
        )}
        {maskedAvailable && <p>{describeRegions(regions)}</p>}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-3">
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
            <Centered>{unavailable}</Centered>
          )}
        </ComparisonPane>
      </div>
    </div>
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
  return `マスク箇所：${DocumentMaskingRegionPolicy.labels(regions).join("、")}（${regions.length} 箇所）`;
}

function ComparisonPane({
  label,
  note = null,
  href,
  scrollRef,
  onScroll,
  children,
}: {
  label: string;
  note?: string | null;
  href: string | null;
  scrollRef: RefObject<HTMLElement | null>;
  onScroll: (source: HTMLElement) => void;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-1.5">
      <div className="flex items-center gap-2 text-xs">
        <span className="rounded-full border border-primary-active bg-accent px-2.5 py-0.5 font-bold text-accent-foreground">
          {label}
        </span>
        {note !== null && (
          <span className="rounded-full border border-ring px-2.5 py-0.5 font-bold text-accent-foreground">
            {note}
          </span>
        )}
        {href !== null && (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${label}を新しいタブで開く`}
            className="inline-flex items-center gap-0.5 rounded-sm text-[11px] font-bold text-primary-active underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowSquareOut aria-hidden className="size-3.5" />
            新しいタブ
          </a>
        )}
      </div>
      <section
        ref={scrollRef}
        aria-label={label}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: キーボードだけでもスクロールできるようにする
        tabIndex={0}
        onScroll={(event) => onScroll(event.currentTarget)}
        className="min-h-0 flex-1 overflow-auto rounded-md border border-border-soft bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
    <div className="relative" style={{ width: `${zoom * 100}%` }}>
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
          className="absolute border-2 border-primary"
          style={regionStyle(region)}
        />
      ))}
      {changes.map((change, index) => (
        <span
          key={`change:${index}`}
          title={MaskingRevisionPolicy.describeChange(change)}
          data-masking-change={change.action}
          className="absolute border-2 border-dashed border-destructive"
          style={regionStyle(change.region)}
        />
      ))}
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

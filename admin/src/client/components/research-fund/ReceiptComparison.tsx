"use client";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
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
  type DocumentPageCache,
  type DocumentPageImage,
  type ReceiptPagePlan,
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

const DOCUMENT_MISSING: DocumentPageImage = { status: "error", message: "書類が見つかりません" };

function useDocumentPage(cache: DocumentPageCache, url: string | null) {
  const image = useSyncExternalStore(cache.subscribe, () => cache.read(url));
  const [displayedSrc, setDisplayedSrc] = useState<string | null>(null);
  return {
    image,
    displayed: image.status === "ready" && image.src === displayedSrc,
    pageCount: image.status === "ready" ? image.pageCount : 0,
    onDisplayed: setDisplayedSrc,
    onBroken: () => {
      if (url !== null) cache.markBroken(url);
    },
    retry: () => {
      if (url !== null) cache.reload(url);
    },
  };
}

export function ReceiptComparison({
  target,
  documentId,
  masking,
  cache,
  plan,
  page,
  pageCount: knownPageCount,
  onPageChange,
  onPageCount,
  heading,
  notice,
  unavailable,
  maskedNote = null,
  changes = [],
  onPageDisplayed,
  onViewed,
}: {
  target: { politicianId: string; bookId: string };
  documentId: string;
  masking: DocumentMasking | undefined;
  cache: DocumentPageCache;
  plan: ReceiptPagePlan;
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  onPageCount: (pageCount: number) => void;
  heading: ReactNode;
  notice: ReactNode;
  unavailable: ReactNode;
  maskedNote?: string | null;
  changes?: readonly MaskingRevisionChange[];
  onPageDisplayed: (page: number) => void;
  onViewed: () => void;
}) {
  const [enlarged, setEnlarged] = useState(false);
  const zoom = enlarged ? ENLARGED_ZOOM : 1;
  const originalRef = useRef<HTMLElement>(null);
  const maskedRef = useRef<HTMLElement>(null);
  const following = useRef<HTMLElement | null>(null);
  const maskedAvailable = unavailable === null;
  const original = useDocumentPage(cache, plan.original);
  const masked = useDocumentPage(cache, plan.masked);
  const pageCount = Math.max(knownPageCount, original.pageCount, masked.pageCount);
  const bothDisplayed = original.displayed && masked.displayed;
  const sawLastPage = bothDisplayed && page === pageCount;
  const allDisplayed =
    (plan.original === null || original.displayed) && (plan.masked === null || masked.displayed);
  const pageMissing =
    (plan.original === null || isOutOfRange(original.image)) &&
    (plan.masked === null || isOutOfRange(masked.image));
  const regions = maskedAvailable ? (masking?.regions ?? null) : null;

  useEffect(() => {
    cache.request(plan, allDisplayed);
  }, [cache, plan, allDisplayed]);

  useEffect(() => {
    onPageCount(pageCount);
  }, [pageCount, onPageCount]);

  useEffect(() => {
    if (pageMissing && page > 1) onPageChange(1);
  }, [pageMissing, page, onPageChange]);

  useEffect(() => {
    if (bothDisplayed) onPageDisplayed(page);
  }, [bothDisplayed, page, onPageDisplayed]);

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
          key={`original:${page}`}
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
          key={`masked:${page}`}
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

function isOutOfRange(image: DocumentPageImage): boolean {
  return image.status === "error" && image.outOfRange === true;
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
  image: DocumentPageImage;
  zoom: number;
  regions: readonly DocumentMaskingRegion[];
  changes: readonly MaskingRevisionChange[];
  onDisplayed: (src: string) => void;
  onBroken: () => void;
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
          onError={onBroken}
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

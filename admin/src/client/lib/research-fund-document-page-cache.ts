export type DocumentPageImage =
  | { status: "loading" }
  | { status: "ready"; src: string; pageCount: number }
  | { status: "error"; message: string; outOfRange?: boolean };

export interface DocumentPageRequest {
  visible: readonly string[];
  upcoming: readonly string[];
  kept: readonly string[];
}

interface CachedPage {
  image: DocumentPageImage;
  controller: AbortController;
}

const LOADING: DocumentPageImage = { status: "loading" };
const MAX_PAGES = 16;
const PAGE_OUT_OF_RANGE_STATUS = 416;
const MAX_CONCURRENT_PRELOADS = 2;

export class DocumentPageCache {
  private pages = new Map<string, CachedPage>();
  private visible: readonly string[] = [];
  private wanted: ReadonlySet<string> = new Set();
  private queue: string[] = [];
  private failedPreloads = new Set<string>();
  private listeners = new Set<() => void>();

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  read(url: string | null): DocumentPageImage {
    return (url === null ? undefined : this.pages.get(url)?.image) ?? LOADING;
  }

  request({ visible, upcoming, kept }: DocumentPageRequest, allDisplayed: boolean): void {
    if (visible.join("\n") !== this.visible.join("\n")) this.failedPreloads.clear();
    this.visible = visible;
    this.wanted = new Set([...visible, ...upcoming, ...kept]);
    this.discardWhere((url, { image }) => image.status === "error" && !visible.includes(url));
    for (const url of visible) this.touchOrLoad(url);
    this.cancelCompetingPreloads();
    this.queue = allDisplayed ? [...upcoming] : [];
    this.preloadNext();
    this.notify();
  }

  reload(url: string): void {
    this.discard(url);
    this.load(url);
    this.cancelCompetingPreloads();
    this.notify();
  }

  markBroken(url: string): void {
    const page = this.pages.get(url);
    if (page?.image.status !== "ready") return;
    URL.revokeObjectURL(page.image.src);
    this.pages.set(url, {
      ...page,
      image: { status: "error", message: "書類の画像を表示できませんでした" },
    });
    this.notify();
  }

  clear(): void {
    this.queue = [];
    this.visible = [];
    this.wanted = new Set();
    this.failedPreloads.clear();
    this.discardWhere(() => true);
    this.notify();
  }

  private touchOrLoad(url: string): void {
    const page = this.pages.get(url);
    if (page === undefined) {
      this.load(url);
      return;
    }
    this.pages.delete(url);
    this.pages.set(url, page);
  }

  private load(url: string): void {
    const controller = new AbortController();
    this.pages.set(url, { image: LOADING, controller });
    void fetchPage(url, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      this.settle(url, controller, result);
    });
  }

  private settle(url: string, controller: AbortController, result: FetchedPage): void {
    if (result.status === "fetched") {
      const src = URL.createObjectURL(result.blob);
      this.pages.set(url, {
        image: { status: "ready", src, pageCount: result.pageCount },
        controller,
      });
    } else if (this.visible.includes(url)) {
      this.pages.set(url, { image: result, controller });
    } else {
      this.pages.delete(url);
      this.failedPreloads.add(url);
    }
    this.preloadNext();
    this.notify();
  }

  private preloadNext(): void {
    while (this.queue.length > 0 && this.preloadingCount() < MAX_CONCURRENT_PRELOADS) {
      const [url, ...rest] = this.queue;
      this.queue = rest;
      if (!this.pages.has(url) && !this.failedPreloads.has(url)) this.load(url);
    }
    this.evict();
  }

  private preloadingCount(): number {
    return [...this.pages].filter(
      ([url, { image }]) => image.status === "loading" && !this.visible.includes(url),
    ).length;
  }

  private cancelCompetingPreloads(): void {
    const waiting = this.visible.some((url) => this.read(url).status === "loading");
    this.discardWhere(
      (url, { image }) =>
        image.status === "loading" &&
        !this.visible.includes(url) &&
        (waiting || !this.wanted.has(url)),
    );
  }

  private evict(): void {
    for (const url of [...this.pages.keys()]) {
      if (this.pages.size <= MAX_PAGES) return;
      if (!this.wanted.has(url)) this.discard(url);
    }
  }

  private discardWhere(matches: (url: string, page: CachedPage) => boolean): void {
    for (const [url, page] of [...this.pages]) if (matches(url, page)) this.discard(url);
  }

  private discard(url: string): void {
    const page = this.pages.get(url);
    if (page === undefined) return;
    page.controller.abort();
    if (page.image.status === "ready") URL.revokeObjectURL(page.image.src);
    this.pages.delete(url);
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}

type FetchedPage =
  | { status: "fetched"; blob: Blob; pageCount: number }
  | { status: "error"; message: string; outOfRange?: boolean };

async function fetchPage(url: string, signal: AbortSignal): Promise<FetchedPage> {
  try {
    const response = await fetch(url, { signal });
    if (!response.ok)
      return {
        status: "error",
        message: await response.text(),
        ...(response.status === PAGE_OUT_OF_RANGE_STATUS && { outOfRange: true }),
      };
    return {
      status: "fetched",
      blob: await response.blob(),
      pageCount: Number(response.headers.get("X-Page-Count")) || 1,
    };
  } catch {
    return { status: "error", message: "書類を読み込めませんでした" };
  }
}

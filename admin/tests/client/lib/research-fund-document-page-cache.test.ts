import { DocumentPageCache } from "@/client/lib/research-fund-document-page-cache";

interface PendingFetch {
  signal: AbortSignal;
  respond: (response: Partial<Response>) => void;
}

const originalFetch = globalThis.fetch;
const { createObjectURL, revokeObjectURL } = URL;
let pending: Map<string, PendingFetch>;
let fetched: string[];
let revoked: string[];
let cache: DocumentPageCache;

beforeEach(() => {
  pending = new Map();
  fetched = [];
  revoked = [];
  cache = new DocumentPageCache();
  let created = 0;
  URL.createObjectURL = () => `blob:${++created}`;
  URL.revokeObjectURL = (src) => revoked.push(src);
  globalThis.fetch = ((url: string, { signal }: { signal: AbortSignal }) => {
    fetched.push(url);
    return new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(new Error("aborted")));
      pending.set(url, { signal, respond: (response) => resolve(response as Response) });
    });
  }) as unknown as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  Object.assign(URL, { createObjectURL, revokeObjectURL });
});

const flush = () => new Promise((resolve) => setImmediate(resolve));

async function succeed(...urls: string[]) {
  for (const url of urls)
    pending.get(url)?.respond({
      ok: true,
      blob: async () => new Blob(),
      headers: new Headers({ "X-Page-Count": "3" }),
    });
  await flush();
}

async function fail(url: string, status = 404) {
  pending.get(url)?.respond({ ok: false, status, text: async () => "失敗" });
  await flush();
}

const show = (visible: string[], upcoming: string[] = [], allDisplayed = false, kept: string[] = []) =>
  cache.request({ visible, upcoming, kept }, allDisplayed);

const sourceOf = (url: string) => {
  const image = cache.read(url);
  return image.status === "ready" ? image.src : null;
};

test("見ている画像が出そろうまで先読みを始めず、出そろったら 2 枚ずつ順に読む", async () => {
  show(["a"], ["b", "c", "d"]);
  expect(fetched).toEqual(["a"]);

  await succeed("a");
  expect(cache.read("a")).toMatchObject({ status: "ready", pageCount: 3 });
  expect(fetched).toEqual(["a"]);

  show(["a"], ["b", "c", "d"], true);
  expect(fetched).toEqual(["a", "b", "c"]);
  await succeed("b");
  expect(fetched).toEqual(["a", "b", "c", "d"]);
});

test("先読みした画像へ移っても、前の画像へ戻っても、読み直さない", async () => {
  show(["a"], ["b"]);
  await succeed("a");
  show(["a"], ["b"], true);
  await succeed("b");

  show(["b"], [], false, ["a"]);
  expect(sourceOf("b")).not.toBeNull();
  show(["a"], ["b"]);
  expect(sourceOf("a")).not.toBeNull();
  expect(fetched).toEqual(["a", "b"]);
});

test("先読みの途中で移ったら、その読み込みを使い、ほかの先読みは止める", async () => {
  show(["a"], ["b", "c"]);
  await succeed("a");
  show(["a"], ["b", "c"], true);

  show(["b"], ["c"]);
  expect(pending.get("b")?.signal.aborted).toBe(false);
  expect(pending.get("c")?.signal.aborted).toBe(true);
  await succeed("b");
  expect(sourceOf("b")).not.toBeNull();
  expect(fetched).toEqual(["a", "b", "c"]);

  show(["b"], ["c"], true);
  expect(fetched).toEqual(["a", "b", "c", "c"]);
});

test("先読みの失敗は伝えず、同じ画像を見ている間は繰り返さず、移ったときに読み直す", async () => {
  show(["a"], ["b"]);
  await succeed("a");
  show(["a"], ["b"], true);
  await fail("b");
  expect(cache.read("b")).toEqual({ status: "loading" });
  show(["a"], ["b"], true);
  expect(fetched).toEqual(["a", "b"]);

  show(["b"]);
  expect(fetched).toEqual(["a", "b", "b"]);
  await fail("b");
  expect(cache.read("b")).toEqual({ status: "error", message: "失敗" });
});

test("表示に失敗した画像は読み直すと新しく読み込む", async () => {
  show(["a"]);
  await succeed("a");
  const src = sourceOf("a");
  cache.markBroken("a");
  expect(cache.read("a").status).toBe("error");
  expect(revoked).toEqual([src]);

  cache.reload("a");
  expect(cache.read("a").status).toBe("loading");
  await succeed("a");
  expect(sourceOf("a")).not.toBeNull();
  expect(fetched).toEqual(["a", "a"]);
});

test("上限の 16 枚を超えたら、残すと指定された画像を除いて、見たのが古いものから捨てる", async () => {
  const urls = Array.from({ length: 16 }, (_, i) => `p${i}`);
  for (const url of urls) {
    show([url]);
    await succeed(url);
  }
  expect(revoked).toEqual([]);
  const [first, second, third] = urls.map(sourceOf);

  show(["p1"], [], false, ["p0"]);
  show(["new"], [], false, ["p0"]);
  expect(revoked).toEqual([third]);
  expect(sourceOf("p0")).toBe(first);
  expect(sourceOf("p1")).toBe(second);
});

test("画像の版が変わって URL が変わったら、前の画像を使い回さない", async () => {
  show(["a?image=v1"]);
  await succeed("a?image=v1");

  show(["a?image=v2"]);
  expect(cache.read("a?image=v2")).toEqual({ status: "loading" });
  expect(fetched).toEqual(["a?image=v1", "a?image=v2"]);
});

test("閉じると、読み込み済みの画像を解放し、途中の読み込みを止める", async () => {
  show(["a"], ["b"]);
  await succeed("a");
  const src = sourceOf("a");
  show(["a"], ["b"], true);

  cache.clear();
  expect(revoked).toEqual([src]);
  expect(pending.get("b")?.signal.aborted).toBe(true);
  expect(cache.read("a")).toEqual({ status: "loading" });
});

test("ページが書類の範囲外だったことを、ほかの失敗と区別できる", async () => {
  show(["a"]);
  await fail("a", 416);
  expect(cache.read("a")).toEqual({ status: "error", message: "失敗", outOfRange: true });
});

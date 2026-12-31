import {
  isCreatingAnyReceipt,
  lastReviewedEntryId,
  nextUnconfirmedIndex,
  openReceiptLink,
  planReceiptPages,
  startReceiptReview,
  summarizeReceiptReview,
} from "@/client/lib/research-fund-receipt-review";
import type { DocumentMasking } from "@/server/contexts/research-fund/domain/models/document-masking";
import type { ReviewEntry } from "@/server/contexts/research-fund/domain/models/journal-review";

const entry = (id: string, documentId: string | null) => ({ id, documentId }) as ReviewEntry;
const masking = (status: DocumentMasking["status"], confirmed = false): DocumentMasking => ({
  documentId: "",
  status,
  error: null,
  regionCount: null,
  regions: null,
  hasMaskedVersion: status === "succeeded",
  instruction: null,
  imageVersion: "v1",
  confirmation: confirmed ? { confirmedAt: "2026-12-28T00:00:00.000Z", confirmedBy: null } : null,
  revision: null,
});

const rows = [entry("e1", "a"), entry("e2", null), entry("e3", "b"), entry("e4", "a"), entry("e5", "c")];

test("一覧の順に、書類のある仕訳の領収書を 1 回ずつ送る", () => {
  expect(startReceiptReview(rows, rows[3])).toEqual({
    documentIds: ["a", "b", "c"],
    index: 0,
    entryId: "e4",
  });
  expect(startReceiptReview(rows, rows[1])).toBeNull();
});

test("一覧から外れた仕訳の領収書から開いても、その領収書を最初に出す", () => {
  expect(startReceiptReview([rows[2]], rows[0])).toMatchObject({ documentIds: ["a", "b"], index: 0 });
});

test("未確認の残りには、公開領収書がまだ無いものと修正中のものを数えず、修正中は別に数える", () => {
  const maskings = {
    a: masking("succeeded", true),
    b: masking("succeeded"),
    c: masking("failed"),
    e: {
      ...masking("running"),
      hasMaskedVersion: true,
      revision: { instruction: "合計金額のマスクを解除する", outcome: { kind: "requested" as const } },
    },
  };
  expect(summarizeReceiptReview(["a", "b", "c", "d", "e"], maskings)).toEqual({
    confirmed: 1,
    unconfirmed: 1,
    revising: 1,
    unavailable: 2,
  });
});

test("表示中でなくても、作成中の領収書が 1 つでもあれば作成中とみなす", () => {
  const confirmed = masking("succeeded", true);
  expect(isCreatingAnyReceipt(["a", "b"], { a: confirmed, b: masking("running") })).toBe(true);
  expect(isCreatingAnyReceipt(["a", "b"], { a: confirmed, b: masking("pending") })).toBe(true);
  expect(isCreatingAnyReceipt(["a", "b"], { a: confirmed, b: masking("failed") })).toBe(false);
  expect(isCreatingAnyReceipt(["a", "b"], { a: confirmed, b: masking("succeeded") })).toBe(false);
});

test("作成を頼んでいない領収書は作成中とみなさない", () => {
  expect(isCreatingAnyReceipt(["a", "b"], { a: masking("succeeded") })).toBe(false);
});

test("次の未確認は、いまの後ろから探し、無ければ先頭に戻って探す", () => {
  const session = { documentIds: ["a", "b", "c"], index: 1, entryId: "e3" };
  const confirmed = masking("succeeded", true);
  const open = masking("succeeded");
  expect(nextUnconfirmedIndex(session, { a: open, b: open, c: open })).toBe(2);
  expect(nextUnconfirmedIndex(session, { a: open, b: open, c: confirmed })).toBe(0);
  expect(nextUnconfirmedIndex(session, { a: confirmed, b: confirmed, c: masking("pending") })).toBeNull();
});

test("閉じたときは最後に見ていた領収書の行を選び、一覧に無ければ選ばない", () => {
  const session = { documentIds: ["a", "b", "c"], index: 0, entryId: "e4" };
  expect(lastReviewedEntryId(session, rows)).toBe("e4");
  expect(lastReviewedEntryId({ ...session, index: 1 }, rows)).toBe("e3");
  expect(lastReviewedEntryId({ ...session, entryId: "e5" }, rows)).toBe("e1");
  expect(lastReviewedEntryId(session, [rows[2]])).toBeNull();
});

describe("先に読み込む画像", () => {
  const target = { politicianId: "p1", bookId: "12" };
  const documentIds = ["a", "b", "c", "d"];
  const done = masking("succeeded");
  const maskings = { a: done, b: done, c: done, d: done };
  const brief = (urls: readonly string[]) =>
    urls.map((url) => {
      const { pathname, searchParams } = new URL(url, "http://localhost");
      const [, id, page] = pathname.match(/documents\/(.+)\/pages\/(.+)/) ?? [];
      return `${id}${page}:${searchParams.get("version")}:${searchParams.get("image")}`;
    });

  test("次の 2 枚の原本と公開領収書の 1 ページ目を読み、いまと前の領収書の 1 ページ目を残す", () => {
    const plan = planReceiptPages({ documentIds, index: 1 }, maskings, target, { page: 1, pageCount: 1 });
    expect(brief(plan.visible)).toEqual(["b1:original:v1", "b1:masked:v1"]);
    expect(brief(plan.upcoming)).toEqual([
      "c1:original:v1",
      "c1:masked:v1",
      "d1:original:v1",
      "d1:masked:v1",
    ]);
    expect(brief(plan.kept)).toEqual(["a1:original:v1", "a1:masked:v1", "b1:original:v1", "b1:masked:v1"]);
  });

  test("複数ページの書類では、次の領収書より先に次のページを読む", () => {
    const at = (page: number) =>
      brief(planReceiptPages({ documentIds, index: 2 }, maskings, target, { page, pageCount: 3 }).upcoming);
    expect(at(2)).toEqual(["c3:original:v1", "c3:masked:v1", "d1:original:v1", "d1:masked:v1"]);
    expect(at(3)).toEqual(["d1:original:v1", "d1:masked:v1"]);
  });

  test("公開領収書がまだ無ければ原本だけを読み、作成を頼んでいなければ何も読まない", () => {
    const plan = planReceiptPages(
      { documentIds, index: 0 },
      { a: done, b: masking("running") },
      target,
      { page: 1, pageCount: 1 },
    );
    expect(brief(plan.upcoming)).toEqual(["b1:original:v1"]);
  });

  test("作り直している間は、修正でも最初からでも、前の公開領収書を読まない", () => {
    const pending = { ...masking("pending"), hasMaskedVersion: true };
    const revising = { ...pending, revision: { instruction: "i", outcome: { kind: "requested" as const } } };
    for (const a of [pending, revising]) {
      const plan = planReceiptPages({ documentIds: ["a"], index: 0 }, { a }, target, { page: 1, pageCount: 1 });
      expect(plan.masked).toBeNull();
      expect(brief(plan.visible)).toEqual(["a1:original:v1"]);
    }
  });

  test("公開領収書が変わると、別の画像として読む", () => {
    const plan = planReceiptPages(
      { documentIds, index: 0 },
      { ...maskings, b: { ...done, imageVersion: "v2" } },
      target,
      { page: 1, pageCount: 1 },
    );
    expect(brief(plan.upcoming)).toContain("b1:masked:v2");
    expect(brief(plan.upcoming)).not.toContain("b1:masked:v1");
  });
});

test("リンクの領収書は、一覧にあればその位置で、無くても帳簿にあれば先頭で開く", () => {
  expect(openReceiptLink({ documentId: "b", page: 2 }, rows, rows)).toEqual({
    documentIds: ["a", "b", "c"],
    index: 1,
    entryId: "e3",
    initialPage: 2,
  });
  expect(openReceiptLink({ documentId: "c", page: 1 }, [rows[0]], rows)).toMatchObject({
    documentIds: ["c", "a"],
    index: 0,
  });
});

test("帳簿に無い領収書のリンクは開けない", () => {
  expect(openReceiptLink({ documentId: "z", page: 1 }, rows, rows)).toBeNull();
});

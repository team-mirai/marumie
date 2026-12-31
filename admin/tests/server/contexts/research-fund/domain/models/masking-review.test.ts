import type { DocumentMasking } from "@/server/contexts/research-fund/domain/models/document-masking";
import { MaskingReview } from "@/server/contexts/research-fund/domain/models/masking-review";

const masking = (overrides: Partial<DocumentMasking>): DocumentMasking => ({
  documentId: "1",
  status: "succeeded",
  error: null,
  regionCount: 0,
  regions: [],
  hasMaskedVersion: true,
  instruction: null,
  imageVersion: "v1",
  confirmation: null,
  revision: null,
  ...overrides,
});
const confirmation = { confirmedAt: "2026-12-28T00:00:00.000Z", confirmedBy: null };

describe("MaskingReview.stateOf", () => {
  it.each([
    ["できていて確認の記録が無い", masking({}), "unconfirmed"],
    ["確認した人が削除されていても記録がある", masking({ confirmation }), "confirmed"],
    ["作り直しの待ち（前の公開領収書が残っている）", masking({ status: "pending" }), "pending"],
    ["作成中", masking({ status: "running" }), "running"],
    ["失敗", masking({ status: "failed" }), "failed"],
    ["作成済みなのにファイルが無い", masking({ hasMaskedVersion: false }), "pending"],
    ["状態が無い", undefined, "pending"],
    [
      "マスク箇所の修正待ち（修正前の公開領収書が残っている）",
      masking({ status: "pending", revision: { instruction: "i", outcome: { kind: "requested" } } }),
      "revising",
    ],
    ["マスク箇所の修正中", masking({ status: "running", revision: { instruction: "i", outcome: { kind: "requested" } } }), "revising"],
    ["修正を終えて未確認", masking({ revision: { instruction: "i", outcome: { kind: "unresolved" } } }), "unconfirmed"],
  ])("%s", (_, target, expected) => {
    expect(MaskingReview.stateOf(target)).toBe(expected);
  });
});

describe("MaskingReview.isRegenerating", () => {
  const requested = { instruction: "i", outcome: { kind: "requested" as const } };
  it.each([
    ["最初から作り直す順番待ち", masking({ status: "pending" }), true],
    ["最初から作り直している", masking({ status: "running" }), true],
    ["修正の順番待ち", masking({ status: "pending", revision: requested }), true],
    ["初めての作成の順番待ち", masking({ status: "pending", hasMaskedVersion: false }), false],
    ["できている", masking({}), false],
    ["失敗した", masking({ status: "failed" }), false],
  ])("%s", (_, target, expected) => {
    expect(MaskingReview.isRegenerating(target)).toBe(expected);
  });
});

describe("MaskingReview.validateConfirm", () => {
  const current = { status: "succeeded" as const, hasMaskedVersion: true, imageVersion: "v1" };

  it("見ていた画像のままなら確認済みにできる", () => {
    expect(MaskingReview.validateConfirm(current, "v1").status).toBe("valid");
  });

  it.each([
    ["別の画像に置き換わっていた", current, "v0", "読み直して"],
    ["作り直しの待ち", { ...current, status: "pending" as const }, "v1", "できていないため"],
    ["ファイルが無い", { ...current, hasMaskedVersion: false }, "v1", "できていないため"],
  ])("%s なら却下理由を返す", (_, target, viewed, message) => {
    const result = MaskingReview.validateConfirm(target, viewed);
    expect(result.status === "invalid" && result.errors[0].message).toContain(message);
  });
});

describe("MaskingReview.stateFrom（#2320）", () => {
  it.each([
    ["作成済みで確認済み", { status: "succeeded", hasMaskedVersion: true, confirmed: true }, "confirmed"],
    ["作成済みで未確認", { status: "succeeded", hasMaskedVersion: true, confirmed: false }, "unconfirmed"],
    ["作成済みなのにファイルが無い", { status: "succeeded", hasMaskedVersion: false, confirmed: true }, "pending"],
    ["作成中", { status: "running", hasMaskedVersion: true, confirmed: false }, "running"],
    ["失敗", { status: "failed", hasMaskedVersion: true, confirmed: false }, "failed"],
  ] as const)("%s の書類は %s", (_label, input, expected) => {
    expect(MaskingReview.stateFrom(input)).toBe(expected);
  });
});

describe("MaskingReview.publicPageNotice（#2320）", () => {
  it("公開中の仕訳の書類で確認済みなら、変更すると「準備中」に戻ることを知らせる", () => {
    expect(MaskingReview.publicPageNotice("confirmed", true)).toBe(
      "公開中です。変更すると、再確認が終わるまで「準備中」と表示されます",
    );
  });

  it.each(["unconfirmed", "pending", "running", "failed"] as const)(
    "公開中の仕訳の書類で %s なら、公開ページでは「準備中」と出ていることを知らせる",
    (state) => {
      expect(MaskingReview.publicPageNotice(state, true)).toBe(
        "公開ページでは「準備中」と表示しています",
      );
    },
  );

  it("公開中の仕訳に使われていない書類には何も出さない", () => {
    expect(MaskingReview.publicPageNotice("confirmed", false)).toBeNull();
    expect(MaskingReview.publicPageNotice("unconfirmed", false)).toBeNull();
  });
});

describe("MaskingReview.appearsOnPublicPage（#2367）", () => {
  it.each([
    ["confirmed", true],
    ["unconfirmed", false],
    ["revising", false],
    ["pending", false],
    ["running", false],
    ["failed", false],
  ] as const)("%s → %s", (state, expected) => {
    expect(MaskingReview.appearsOnPublicPage(state)).toBe(expected);
  });
});

describe("MaskingReview.publicPageAppearance（#2322）", () => {
  it.each([
    ["公開中・確認済み", "confirmed", true, "公開ページに表示中"],
    ["公開中・未確認", "unconfirmed", true, "公開ページでは「準備中」と表示中"],
    ["公開中・失敗", "failed", true, "公開ページでは「準備中」と表示中"],
    ["公開前・確認済み", "confirmed", false, "公開すると表示"],
    ["公開前・未作成", "pending", false, "公開しても「準備中」と表示"],
    ["公開前・修正中", "revising", false, "公開しても「準備中」と表示"],
  ] as const)("%s", (_label, state, published, expected) => {
    expect(MaskingReview.publicPageAppearance(state, published)).toBe(expected);
  });
});

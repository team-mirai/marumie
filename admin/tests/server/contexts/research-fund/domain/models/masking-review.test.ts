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

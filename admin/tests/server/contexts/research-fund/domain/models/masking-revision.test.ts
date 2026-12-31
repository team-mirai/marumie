import type { DocumentMasking } from "@/server/contexts/research-fund/domain/models/document-masking";
import { MASKING_INSTRUCTION_MAX_LENGTH } from "@/server/contexts/research-fund/domain/models/document-masking";
import type { DocumentMaskingRegion } from "@/server/contexts/research-fund/domain/models/masking-region";
import {
  type MaskingRequestAnswer,
  type MaskingRequestPageStatus,
  MaskingRevisionPolicy,
} from "@/server/contexts/research-fund/domain/models/masking-revision";
import { RF_ERROR_CODES } from "@/server/contexts/research-fund/domain/types/validation";

const ADDRESS: DocumentMaskingRegion = { page: 1, x: 0.1, y: 0.1, width: 0.3, height: 0.05, label: "住所" };
const AMOUNT: DocumentMaskingRegion = { page: 1, x: 0.5, y: 0.8, width: 0.2, height: 0.05, label: "個人情報" };
const PHONE: DocumentMaskingRegion = { page: 2, x: 0.1, y: 0.2, width: 0.2, height: 0.05, label: "電話番号" };
const NAME: DocumentMaskingRegion = { page: 1, x: 0.6, y: 0.1, width: 0.2, height: 0.05, label: "氏名" };

describe("MaskingRevisionPolicy.apply", () => {
  it("解除を指示した箇所だけを外し、ほかの箇所は位置・種類・順序を変えない", () => {
    expect(
      MaskingRevisionPolicy.apply([ADDRESS, AMOUNT, PHONE], {
        unmask: [{ regionIndex: 1, item: "合計金額" }],
        mask: [],
        requests: [["resolved" as const]],
      }),
    ).toEqual({
      kind: "applied",
      regions: [ADDRESS, PHONE],
      changes: [{ action: "unmask", item: "合計金額", region: AMOUNT }],
    });
  });

  it("マスクを指示した箇所は後ろに足し、すでにマスクしている箇所は足さない", () => {
    expect(
      MaskingRevisionPolicy.apply([ADDRESS], {
        unmask: [],
        mask: [
          { region: NAME, item: "宿泊者の氏名" },
          { region: { ...ADDRESS }, item: "住所" },
          { region: { ...NAME }, item: "宿泊者の氏名" },
        ],
        requests: [["resolved" as const]],
      }),
    ).toEqual({
      kind: "applied",
      regions: [ADDRESS, NAME],
      changes: [{ action: "mask", item: "宿泊者の氏名", region: NAME }],
    });
  });

  it("項目名が空なら、箇所の種類を項目名にする", () => {
    const result = MaskingRevisionPolicy.apply([ADDRESS], {
      unmask: [{ regionIndex: 0, item: " " }],
      mask: [],
      requests: [["resolved" as const]],
    });
    expect(result.kind === "applied" && result.changes[0].item).toBe("住所");
  });

  it.each([
    ["何も変わらない", { unmask: [], mask: [], requests: [["resolved" as const]] }],
    ["特定できなかった指示が残っている", { unmask: [{ regionIndex: 0, item: "住所" }], mask: [], requests: [["resolved" as const], ["unresolved" as const]] }],
    ["今は無い箇所を外そうとした", { unmask: [{ regionIndex: 5, item: "住所" }], mask: [], requests: [["resolved" as const]] }],
    ["すでにマスクしている箇所だけを足そうとした", { unmask: [], mask: [{ region: ADDRESS, item: "住所" }], requests: [["resolved" as const]] }],
    ["同じ箇所を外して同じ種類で足し直した", { unmask: [{ regionIndex: 0, item: "住所" }], mask: [{ region: { ...ADDRESS }, item: "住所" }], requests: [["resolved" as const]] }],
    [
      "ほかに変わる箇所があっても、ある依頼で外した箇所を別の依頼で足し直した",
      {
        unmask: [{ regionIndex: 0, item: "住所" }, { regionIndex: 1, item: "合計金額" }],
        mask: [{ region: { ...ADDRESS }, item: "住所" }],
        requests: [["resolved" as const], ["resolved" as const], ["resolved" as const]],
      },
    ],
  ])("%s ときは、特定できなかったことにして位置を変えない", (_, edits) => {
    expect(MaskingRevisionPolicy.apply([ADDRESS, AMOUNT], edits)).toEqual({ kind: "unresolved" });
  });
});

describe("MaskingRevisionPolicy.apply の依頼ごとの集計", () => {
  const unmaskAmount = { unmask: [{ regionIndex: 1, item: "合計金額" }], mask: [] };

  it.each<[string, MaskingRequestPageStatus[][], "applied" | "unresolved"]>([
    ["どのページにも見当たらない依頼が残る", [["resolved", "not_on_page"], ["not_on_page", "not_on_page"]], "unresolved"],
    ["ほかのページで満たされていても、特定できないページがある", [["resolved", "unresolved"]], "unresolved"],
    ["依頼が 1 件も無い", [], "unresolved"],
    ["残りの依頼は、求められた状態にもうなっている", [["resolved", "not_on_page"], ["not_on_page", "already_satisfied"]], "applied"],
    ["どの依頼にも関係しないページがある", [["resolved", "not_on_page", "not_on_page"], ["not_on_page", "not_on_page", "resolved"]], "applied"],
  ])("%s とき", (_, requests, kind) => {
    expect(MaskingRevisionPolicy.apply([ADDRESS, AMOUNT], { ...unmaskAmount, requests }).kind).toBe(kind);
  });
});

describe("MaskingRevisionPolicy.pageStatuses", () => {
  const first = { requestIndex: 0, status: "resolved" as const };
  const second = { requestIndex: 1, status: "not_on_page" as const };

  it("回答の順番によらず、依頼の順に結果を並べる", () => {
    expect(MaskingRevisionPolicy.pageStatuses(2, [second, first], [0, 0])).toEqual(["resolved", "not_on_page"]);
  });

  it.each<[string, MaskingRequestAnswer[], number[], MaskingRequestPageStatus[]]>([
    ["回答の無い依頼", [first], [0], ["resolved", "unresolved"]],
    ["回答が 2 つある依頼", [first, second, second], [0], ["resolved", "unresolved"]],
    ["特定できたのに箇所が無い依頼", [first, second], [], ["unresolved", "not_on_page"]],
    ["見当たらないのに箇所がある依頼", [first, second], [0, 1], ["resolved", "unresolved"]],
  ])("%s は、特定できなかったことにする", (_, answers, edited, expected) => {
    expect(MaskingRevisionPolicy.pageStatuses(2, answers, edited)).toEqual(expected);
  });

  it.each<[string, MaskingRequestAnswer[], number[]]>([
    ["結果", [first, second, { requestIndex: 2, status: "not_on_page" }], [0]],
    ["箇所", [first, second], [0, -1]],
  ])("一覧に無い依頼の%sが混ざっていれば、どの依頼の回答かを信用できないので、すべて特定できなかったことにする", (_, answers, edited) => {
    expect(MaskingRevisionPolicy.pageStatuses(2, answers, edited)).toEqual(["unresolved", "unresolved"]);
  });
});

describe("MaskingRevisionPolicy の入力と受け付け", () => {
  it("修正内容は前後の空白を落とし、空欄は指示なしとして扱い、長すぎる内容は受け付けない", () => {
    expect(MaskingRevisionPolicy.validateInstruction("  合計金額のマスクを解除する\n")).toEqual({
      status: "valid",
      value: "合計金額のマスクを解除する",
    });
    expect(MaskingRevisionPolicy.validateInstruction("   ")).toEqual({ status: "valid", value: null });
    expect(MaskingRevisionPolicy.validateInstruction("あ".repeat(MASKING_INSTRUCTION_MAX_LENGTH + 1)).status).toBe(
      "invalid",
    );
  });

  const current = { status: "succeeded" as const, hasMaskedVersion: true, hasRegions: true, imageVersion: "v1" };

  it.each([
    ["見ていた画像のまま", current, "valid", undefined],
    ["見ている間に画像が変わった", { ...current, imageVersion: "v2" }, "invalid", RF_ERROR_CODES.DOCUMENT_IMAGE_REPLACED],
    ["公開領収書ができていない", { ...current, status: "running" as const }, "invalid", RF_ERROR_CODES.INVALID_DOCUMENT],
    ["位置が保存されていない", { ...current, hasRegions: false }, "invalid", RF_ERROR_CODES.MASKING_REGIONS_MISSING],
  ])("%s", (_, target, status, code) => {
    const result = MaskingRevisionPolicy.validateRequest(target, "v1");
    expect(result.status).toBe(status);
    if (result.status === "invalid") expect(result.errors[0].code).toBe(code);
  });

  const masking = (overrides: Partial<DocumentMasking>): DocumentMasking => ({
    documentId: "1",
    status: "succeeded",
    error: null,
    regionCount: 1,
    regions: [ADDRESS],
    hasMaskedVersion: true,
    instruction: null,
    imageVersion: "v1",
    confirmation: null,
    revision: null,
    ...overrides,
  });

  it("確認済み・未確認の公開領収書だけを修正でき、位置が無ければ先に作り直しが要る", () => {
    expect(MaskingRevisionPolicy.canRevise(masking({}))).toBe(true);
    expect(
      MaskingRevisionPolicy.canRevise(masking({ confirmation: { confirmedAt: "2026-12-28T00:00:00.000Z", confirmedBy: null } })),
    ).toBe(true);
    expect(MaskingRevisionPolicy.canRevise(masking({ status: "failed" }))).toBe(false);
    expect(MaskingRevisionPolicy.canRevise(undefined)).toBe(false);
    expect(MaskingRevisionPolicy.needsRecreation(masking({ regions: null }))).toBe(true);
    expect(MaskingRevisionPolicy.needsRecreation(masking({}))).toBe(false);
  });

  it("変わった箇所を、項目名と、マスクしたか解除したかで表す", () => {
    expect(MaskingRevisionPolicy.describeChange({ action: "unmask", item: "合計金額" })).toBe("「合計金額」のマスクを解除しました");
    expect(MaskingRevisionPolicy.describeChange({ action: "mask", item: "宿泊者の住所" })).toBe("「宿泊者の住所」をマスクしました");
  });
});

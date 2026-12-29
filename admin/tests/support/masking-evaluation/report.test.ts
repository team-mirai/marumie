import type { Finding } from "./judge";
import { formatDocumentResult, formatReport, hasFailure, parseRepeat } from "./report";

const leak: Finding = {
  kind: "leak",
  page: 1,
  run: 3,
  start: 4,
  text: "4183",
  context: "090-0000-4183",
  item: "member-phone",
  labels: [],
};
const overpaint: Finding = {
  kind: "overpaint",
  page: 2,
  run: 0,
  start: 0,
  text: "合計",
  context: "合計",
  item: null,
  labels: ["住所"],
};

describe("formatDocumentResult", () => {
  it("1 回だけ測ったときは、漏れと塗りすぎの数と文字列を一覧にする", () => {
    const text = formatDocumentResult({
      id: "01",
      title: "宿泊",
      attempts: [{ findings: [overpaint, leak] }],
    });

    expect(text).toBe(
      [
        "### 01（宿泊）：漏れ 1 件・塗りすぎ 1 件",
        "",
        "- 漏れ「4183」（1 ページ目、「090-0000-4183」の一部、ルールの項目：議員本人の電話番号）",
        "- 塗りすぎ「合計」（2 ページ目、塗った種類：住所）",
      ].join("\n"),
    );
  });

  it("繰り返したときは、文字列ごとに何回中何回かを出し、実行エラーの回があっても他の回を数える", () => {
    const text = formatDocumentResult({
      id: "01",
      title: "宿泊",
      attempts: [
        { findings: [leak] },
        { findings: [] },
        { error: "timeout" },
        { findings: [leak, overpaint] },
        { findings: [] },
      ],
    });

    expect(text).toContain("漏れ「4183」：5 回中 2 回");
    expect(text).toContain("塗りすぎ「合計」：5 回中 1 回");
    expect(text).toContain("実行エラー（3 回目）：timeout");
  });
});

describe("hasFailure", () => {
  it("1 回でも漏れ・塗りすぎ・実行エラーがあれば失敗とする", () => {
    const base = { id: "01", title: "宿泊" };
    expect(hasFailure({ ...base, attempts: [{ findings: [] }, { findings: [] }] })).toBe(false);
    expect(hasFailure({ ...base, attempts: [{ findings: [] }, { findings: [leak] }] })).toBe(true);
    expect(hasFailure({ ...base, attempts: [{ error: "timeout" }] })).toBe(true);
  });
});

describe("formatReport", () => {
  it("失敗の無い書類も含めて、書類ごとの数を表にする", () => {
    const report = formatReport([
      { id: "01", title: "宿泊", attempts: [{ findings: [leak] }] },
      { id: "02", title: "通販", attempts: [{ findings: [] }] },
    ]);

    expect(report).toContain("| 01 | 宿泊 | 1 | 0 | 0 |");
    expect(report).toContain("| 02 | 通販 | 0 | 0 | 0 |");
  });
});

describe("parseRepeat", () => {
  it("指定が無ければ 1 回、整数ならその回数にし、それ以外は断る", () => {
    expect(parseRepeat(undefined)).toBe(1);
    expect(parseRepeat("5")).toBe(5);
    expect(() => parseRepeat("0")).toThrow("1 以上の整数");
    expect(() => parseRepeat("abc")).toThrow("1 以上の整数");
  });
});

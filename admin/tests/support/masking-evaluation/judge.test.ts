import type { DocumentMaskingRegion } from "@/server/contexts/research-fund/domain/models/masking-region";
import { judgeMasking } from "./judge";
import type { Expectation, TruthPage, TruthRun } from "./truth";

const PAGE = { width: 1000, height: 1000 };
const FONT_SIZE = 20;

function run(text: string, expect: Expectation, left: number, top: number): TruthRun {
  return {
    text,
    expect,
    fontSize: FONT_SIZE,
    boxes: Array.from(text).map((_, index) => [
      (left + index * FONT_SIZE + 1) / PAGE.width,
      (top + 1) / PAGE.height,
      (FONT_SIZE - 2) / PAGE.width,
      (FONT_SIZE - 2) / PAGE.height,
    ]),
  };
}

function region(x: number, y: number, width: number, height: number, page = 1): DocumentMaskingRegion {
  return {
    page,
    x: x / PAGE.width,
    y: y / PAGE.height,
    width: width / PAGE.width,
    height: height / PAGE.height,
    label: "電話番号",
  };
}

function judge(pageRuns: TruthRun[][], regions: DocumentMaskingRegion[]) {
  const pages: TruthPage[] = pageRuns.map((runs) => ({ ...PAGE, runs }));
  return judgeMasking({ pages }, regions).map(({ kind, page, text }) => ({ kind, page, text }));
}

describe("judgeMasking", () => {
  const heading = run("電話", "keep", 100, 100);
  const value = run("0123", "mask", 140, 100);
  const after = run("円です", "keep", 220, 100);
  const line = [heading, value, after];

  it("塗る文字がすべて隠れ、隣の文字に余白が少しかかるだけなら、漏れも塗りすぎも無い", () => {
    expect(judge([line], [region(136, 96, 88, 28)])).toEqual([]);
  });

  it("塗る文字が 1 つも隠れていなければ、値の全体が漏れになる", () => {
    expect(judge([line], [])).toEqual([{ kind: "leak", page: 1, text: "0123" }]);
  });

  it("塗る文字の一部だけが隠れていれば、隠れていない文字だけが漏れになる", () => {
    expect(judge([line], [region(140, 96, 40, 28)])).toEqual([{ kind: "leak", page: 1, text: "23" }]);
  });

  it("離れた箇所の漏れは、別々の文字列として出す", () => {
    expect(judge([line], [region(160, 96, 40, 28)])).toEqual([
      { kind: "leak", page: 1, text: "0" },
      { kind: "leak", page: 1, text: "3" },
    ]);
  });

  it("文字の上半分しか隠れていなければ漏れになる", () => {
    expect(judge([line], [region(136, 90, 88, 20)])).toEqual([{ kind: "leak", page: 1, text: "0123" }]);
  });

  it("複数の箇所を合わせて文字が隠れていれば、漏れにならない", () => {
    expect(judge([line], [region(136, 96, 54, 28), region(190, 96, 34, 28)])).toEqual([]);
  });

  it("隠れた面積が 8 割をわずかに下回れば漏れになり、わずかに上回れば漏れにならない", () => {
    const char = run("0", "mask", 0, 0);
    expect(judge([[char]], [region(0, 0, 1 + 18 * 0.79, 20)])).toEqual([
      { kind: "leak", page: 1, text: "0" },
    ]);
    expect(judge([[char]], [region(0, 0, 1 + 18 * 0.81, 20)])).toEqual([]);
  });

  describe.each([0, 100, 140, 333, 620, 907])("文字の左端が %i のとき", (left) => {
    const covering = (ratio: number) => [region(left - 9, 90, 10 + 18 * ratio, 40)];

    it("隠れた面積が 8 割ちょうどなら漏れにならず、わずかに下回れば漏れになる", () => {
      const char = run("0", "mask", left, 100);
      const leak = [{ kind: "leak", page: 1, text: "0" }];
      expect(judge([[char]], covering(0.7999))).toEqual(leak);
      expect(judge([[char]], covering(0.8))).toEqual([]);
      expect(judge([[char]], covering(0.8001))).toEqual([]);
    });

    it("隠れた面積が半分ちょうどなら塗りすぎになり、わずかに下回れば塗りすぎにならない", () => {
      const char = run("0", "keep", left, 100);
      const overpaint = [{ kind: "overpaint", page: 1, text: "0" }];
      expect(judge([[char]], covering(0.4999))).toEqual([]);
      expect(judge([[char]], covering(0.5))).toEqual(overpaint);
      expect(judge([[char]], covering(0.5001))).toEqual(overpaint);
    });
  });

  it("複数の箇所が重なった部分は、1 度だけ数える", () => {
    const char = run("0", "mask", 0, 0);
    expect(judge([[char]], [region(0, 0, 13, 20), region(4, 0, 9, 20)])).toEqual([
      { kind: "leak", page: 1, text: "0" },
    ]);
  });

  it("塗ってはいけない文字が隠れていれば塗りすぎになり、塗った種類も分かる", () => {
    const regions = [region(96, 96, 128, 28)];
    expect(judge([line], regions)).toEqual([{ kind: "overpaint", page: 1, text: "電話" }]);
    expect(judgeMasking({ pages: [{ ...PAGE, runs: line }] }, regions)[0].labels).toEqual(["電話番号"]);
  });

  it("隣の幅の狭い記号に余白がかかるだけでは、塗りすぎにならない", () => {
    const colon: TruthRun = { ...run(":", "keep", 0, 0), boxes: [[0.137, 0.103, 0.002, 0.014]] };
    expect(judge([[colon, value]], [region(136, 96, 88, 28)])).toEqual([]);
  });

  it("隣の文字が半分以上隠れていれば、塗りすぎになる", () => {
    expect(judge([line], [region(128, 96, 96, 28)])).toEqual([
      { kind: "overpaint", page: 1, text: "話" },
    ]);
  });

  it("上の行に余白が少しかかるだけでは塗りすぎにならず、行ごと隠れれば塗りすぎになる", () => {
    const above = run("合計", "keep", 140, 76);
    expect(judge([[above, ...line]], [region(136, 92, 88, 32)])).toEqual([]);
    expect(judge([[above, ...line]], [region(136, 72, 88, 52)])).toEqual([
      { kind: "overpaint", page: 1, text: "合計" },
    ]);
  });

  it("どちらでもよい文字は、隠れていてもいなくても数えない", () => {
    const either = run("K-01", "either", 100, 100);
    expect(judge([[either]], [])).toEqual([]);
    expect(judge([[either]], [region(90, 90, 200, 40)])).toEqual([]);
  });

  it("別のページのマスクでは隠れたことにしない", () => {
    expect(judge([[value], [value]], [region(136, 96, 88, 28, 2)])).toEqual([
      { kind: "leak", page: 1, text: "0123" },
    ]);
  });
});

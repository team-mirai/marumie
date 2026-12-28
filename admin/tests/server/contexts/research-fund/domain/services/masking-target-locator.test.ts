import type { PageText, TextLine } from "@/server/contexts/research-fund/domain/models/page-text";
import {
  locateMaskingOccurrence,
  locateMaskingTargets,
  type MaskingTarget,
} from "@/server/contexts/research-fund/domain/services/masking-target-locator";

const PAGE = { width: 2000, height: 3000 };

function line(text: string, y: number, x = 100): TextLine {
  return {
    chars: Array.from(text).map((char, index) => ({
      text: char,
      box: { x: x + index * 20, y, width: 20, height: 30 },
    })),
  };
}

describe("locateMaskingTargets", () => {
  it("示した行で文字列を探し、一致した文字の範囲だけを余白を付けて塗る（同じ行の見出し・金額は塗らない）", () => {
    const text: PageText = { lines: [line("請求番号INV-001 金額¥12,345", 100)] };

    const result = locateMaskingTargets(text, [{ lineIndex: 0, text: "INV-001", label: "個人情報" }], PAGE);

    expect(result).toEqual({
      regions: [{ x: 100 + 4 * 20 - 6, y: 94, width: 7 * 20 + 12, height: 42, label: "個人情報" }],
      unresolved: [],
    });
  });

  it("同じ矩形になる塗る対象（LLM と規則が同じ文字列を選んだときなど）は 1 つにまとめ、先に選ばれた方の種類を表示する", () => {
    const text: PageText = { lines: [line("携帯 090-1234-5678", 100)] };

    const result = locateMaskingTargets(
      text,
      [
        { lineIndex: 0, text: "090-1234-5678", label: "電話番号" },
        { lineIndex: null, text: "090-1234-5678", label: "個人情報" },
      ],
      PAGE,
    );

    expect(result.unresolved).toEqual([]);
    expect(result.regions).toHaveLength(1);
    expect(result.regions[0].label).toBe("電話番号");
  });

  it("位置（start）を持つ対象は、その位置の箇所だけを塗る", () => {
    const text: PageText = { lines: [line("末尾1234 残高1234円", 100)] };

    const result = locateMaskingTargets(text, [{ lineIndex: 0, text: "1234", label: "カード番号", start: 2 }], PAGE);

    expect(result.regions).toEqual([{ x: 100 + 2 * 20 - 6, y: 94, width: 4 * 20 + 12, height: 42, label: "カード番号" }]);
  });

  it("位置（start）に文字列が無ければ、行の中で一致する全ての箇所を塗る", () => {
    const text: PageText = { lines: [line("末尾1234 残高1234円", 100)] };

    const result = locateMaskingTargets(text, [{ lineIndex: 0, text: "1234", label: "カード番号", start: 5 }], PAGE);

    expect(result.regions).toHaveLength(2);
  });

  it("半角カナの濁点は前の文字と合わせて探す（行全体を正規化した文字列と同じに扱う）", () => {
    const text: PageText = { lines: [line("名義 ﾔﾏﾀﾞ", 100)] };

    const result = locateMaskingTargets(text, [{ lineIndex: 0, text: "ヤマダ", label: "カード名義" }], PAGE);

    expect(result.regions).toEqual([{ x: 100 + 3 * 20 - 6, y: 94, width: 4 * 20 + 12, height: 42, label: "カード名義" }]);
  });

  it("全角・半角、空白、大文字・小文字、ダッシュの種類の違いは無視して探す", () => {
    const text: PageText = { lines: [line("ＴＥＬ ０９０−１２３４ ５６７８", 100)] };

    const result = locateMaskingTargets(text, [{ lineIndex: 0, text: "090-12345678", label: "電話番号" }], PAGE);

    expect(result.regions).toEqual([{ x: 100 + 4 * 20 - 6, y: 94, width: 13 * 20 + 12, height: 42, label: "電話番号" }]);
  });

  it("示した行に無ければ全ての行で探す（LLM が行を取り違えても、文字列の位置を塗る）", () => {
    const text: PageText = { lines: [line("電話番号", 100), line("090-1234-5678", 150), line("取扱番号 7788", 200)] };

    const result = locateMaskingTargets(text, [{ lineIndex: 2, text: "090-1234-5678", label: "電話番号" }], PAGE);

    expect(result.regions).toEqual([{ x: 94, y: 144, width: 13 * 20 + 12, height: 42, label: "電話番号" }]);
  });

  it("同じ文字列が何度も出てくれば、すべて塗る", () => {
    const text: PageText = { lines: [line("会員番号 A1 / A1", 100)] };

    const result = locateMaskingTargets(text, [{ lineIndex: 0, text: "A1", label: "会員番号" }], PAGE);

    expect(result.regions).toHaveLength(2);
  });

  it("どの行にも見つからなければ、漏らさないよう示した行を丸ごと塗る", () => {
    const text: PageText = { lines: [line("電話 O9O-1234", 100)] };

    const result = locateMaskingTargets(text, [{ lineIndex: 0, text: "090-1234", label: "電話番号" }], PAGE);

    expect(result).toEqual({
      regions: [{ x: 94, y: 94, width: 11 * 20 + 12, height: 42, label: "電話番号" }],
      unresolved: [],
    });
  });

  it("行を示さず（読み取れていない）、どの行にも見つからなければ unresolved として返す", () => {
    const text: PageText = { lines: [line("領収書", 100)] };
    const target: MaskingTarget = { lineIndex: null, text: "1234-5678", label: "カード番号" };

    expect(locateMaskingTargets(text, [target], PAGE)).toEqual({ regions: [], unresolved: [target] });
  });

  it("範囲外の行番号は、行を示さなかったものとして扱う", () => {
    const text: PageText = { lines: [line("領収書", 100)] };
    const target: MaskingTarget = { lineIndex: 5, text: "1234", label: "カード番号" };

    expect(locateMaskingTargets(text, [target], PAGE).unresolved).toEqual([target]);
  });

  it("空白と大きさの無い文字（PDF で補われた空白など）は、塗る範囲の計算に含めない", () => {
    const text: PageText = {
      lines: [
        {
          chars: [
            { text: "A", box: { x: 500, y: 100, width: 20, height: 30 } },
            { text: " ", box: { x: 0, y: 0, width: 0, height: 0 } },
            { text: "B", box: { x: 540, y: 100, width: 20, height: 30 } },
          ],
        },
      ],
    };

    const result = locateMaskingTargets(text, [{ lineIndex: 0, text: "A B", label: "会員番号" }], PAGE);

    expect(result.regions).toEqual([{ x: 494, y: 94, width: 72, height: 42, label: "会員番号" }]);
  });

  it("ページの端からはみ出す分はページ内に収める", () => {
    const text: PageText = { lines: [line("1234", 0, 0)] };

    const result = locateMaskingTargets(text, [{ lineIndex: 0, text: "1234", label: "会員番号" }], {
      width: 70,
      height: 100,
    });

    expect(result.regions).toEqual([{ x: 0, y: 0, width: 70, height: 36, label: "会員番号" }]);
  });

  it("空の文字列は塗らない", () => {
    const text: PageText = { lines: [line("領収書", 100)] };

    expect(locateMaskingTargets(text, [{ lineIndex: 0, text: " ", label: "個人情報" }], PAGE)).toEqual({
      regions: [],
      unresolved: [],
    });
  });
});

describe("locateMaskingOccurrence", () => {
  const text: PageText = {
    lines: [line("末尾1234 残高1234円", 100), line("会員番号 A1", 150), line("伝票 1234", 200)],
  };
  const target = { lineIndex: 0, text: "1234", label: "カード番号" as const };

  it.each([
    [1, 2],
    [2, 9],
  ])("示した行の %s 番目の出現だけを返す", (occurrence, start) => {
    expect(locateMaskingOccurrence(text, { ...target, occurrence }, PAGE)).toEqual({
      x: 100 + start * 20 - 6,
      y: 94,
      width: 4 * 20 + 12,
      height: 42,
      label: "カード番号",
    });
  });

  it.each([null, 0, -1, 3])("何番目かの答えが %s で、出現を区別できなければ null を返す", (occurrence) => {
    expect(locateMaskingOccurrence(text, { ...target, occurrence }, PAGE)).toBeNull();
  });

  it("行の中に 1 つしか無ければ、何番目かの答えが無くても返す", () => {
    const result = locateMaskingOccurrence(text, { ...target, lineIndex: 2, occurrence: null }, PAGE);

    expect(result).toMatchObject({ x: 100 + 3 * 20 - 6, y: 194 });
  });

  it("示した行に無ければ、ほかの行にあっても null を返す", () => {
    expect(locateMaskingOccurrence(text, { ...target, text: "A1", occurrence: 1 }, PAGE)).toBeNull();
  });

  it("行を示さないときは、ページに 1 つだけあれば返し、複数あれば null を返す", () => {
    const anywhere = { ...target, lineIndex: null };

    expect(locateMaskingOccurrence(text, { ...anywhere, text: "A1", occurrence: null }, PAGE)).toMatchObject({ y: 144 });
    expect(locateMaskingOccurrence(text, { ...anywhere, occurrence: null }, PAGE)).toBeNull();
    expect(locateMaskingOccurrence(text, { ...anywhere, occurrence: 1 }, PAGE)).toBeNull();
  });

  it.each([
    ["空の文字列", { ...target, text: " ", occurrence: 1 }],
    ["範囲外の行番号", { ...target, lineIndex: 9, occurrence: 1 }],
  ])("%sは null を返す", (_, invalid) => {
    expect(locateMaskingOccurrence(text, invalid, PAGE)).toBeNull();
  });
});

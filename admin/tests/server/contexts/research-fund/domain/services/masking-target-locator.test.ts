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

  it("ハイフンで折り返す値を LLM が 1 件で答えても、行ごとに塗る", () => {
    const text: PageText = {
      lines: [line("Order ID", 50), line("0000-12a4-", 100), line("34cd", 150), line("Total 1,234", 200)],
    };

    const result = locateMaskingTargets(
      text,
      [{ lineIndex: 1, text: "0000-12a4-34cd", label: "予約注文番号" }],
      PAGE,
    );

    expect(result).toEqual({
      regions: [
        { x: 94, y: 94, width: 10 * 20 + 12, height: 42, label: "予約注文番号" },
        { x: 94, y: 144, width: 4 * 20 + 12, height: 42, label: "予約注文番号" },
      ],
      unresolved: [],
    });
  });

  it("3 行以上に折り返す値も、すべての行を塗る", () => {
    const text: PageText = {
      lines: [line("Order ID 0000-11bb-", 100), line("22cc-12ab-", 150), line("34cd", 200), line("Total", 250)],
    };

    const result = locateMaskingTargets(
      text,
      [{ lineIndex: 0, text: "0000-11bb-22cc-12ab-34cd", label: "予約注文番号" }],
      PAGE,
    );

    expect(result).toEqual({
      regions: [
        { x: 94 + 9 * 20, y: 94, width: 10 * 20 + 12, height: 42, label: "予約注文番号" },
        { x: 94, y: 144, width: 10 * 20 + 12, height: 42, label: "予約注文番号" },
        { x: 94, y: 194, width: 4 * 20 + 12, height: 42, label: "予約注文番号" },
      ],
      unresolved: [],
    });
  });

  it.each([0, 1, null])("同じ値が 1 行に収まる箇所と折り返す箇所の両方にあれば、どちらも塗る（示した行: %s）", (lineIndex) => {
    const text: PageText = {
      lines: [line("0000-12a4-34cd", 100), line("0000-12a4-", 150), line("34cd", 200), line("Total", 250)],
    };

    const result = locateMaskingTargets(text, [{ lineIndex, text: "0000-12a4-34cd", label: "予約注文番号" }], PAGE);

    expect(result.unresolved).toEqual([]);
    expect(result.regions.map(({ y, width }) => ({ y, width }))).toEqual([
      { y: 94, width: 14 * 20 + 12 },
      { y: 144, width: 10 * 20 + 12 },
      { y: 194, width: 4 * 20 + 12 },
    ]);
  });

  it("折り返しの候補が多い行が続いても、同じ探索を繰り返さず unresolved として返す", () => {
    const count = 30;
    const text: PageText = {
      lines: Array.from({ length: count }, (_, index) => line("A- ".repeat(count), index * 50)),
    };
    const target: MaskingTarget = { lineIndex: null, text: `${"A-".repeat(count)}Z`, label: "会員番号" };

    expect(locateMaskingTargets(text, [target], PAGE)).toEqual({ regions: [], unresolved: [target] });
  });

  it("語の途中で一致しただけの行は折り返しとみなさず、示した行を丸ごと塗る", () => {
    const text: PageText = { lines: [line("AB-XY", 100), line("TOTAL CD", 150), line("AB-CO", 200)] };

    const result = locateMaskingTargets(text, [{ lineIndex: 2, text: "AB-CD", label: "会員番号" }], PAGE);

    expect(result).toEqual({
      regions: [{ x: 94, y: 194, width: 5 * 20 + 12, height: 42, label: "会員番号" }],
      unresolved: [],
    });
  });

  it("折り返した値があれば、語の途中で一致しただけのほかの行は塗らない", () => {
    const text: PageText = {
      lines: [line("AB-KEEP", 100), line("KEEP CD", 150), line("AB-", 200), line("CD", 250)],
    };

    const result = locateMaskingTargets(text, [{ lineIndex: 2, text: "AB-CD", label: "会員番号" }], PAGE);

    expect(result.regions.map((region) => region.y)).toEqual([194, 244]);
  });

  it("示した行で折り返しているのに続きが見つからなければ、示した行を塗ったうえで unresolved としても返す", () => {
    const text: PageText = { lines: [line("0000-12ab-", 100), line("34cO", 150)] };
    const target: MaskingTarget = { lineIndex: 0, text: "0000-12ab-34c0", label: "予約注文番号" };

    expect(locateMaskingTargets(text, [target], PAGE)).toEqual({
      regions: [{ x: 94, y: 94, width: 10 * 20 + 12, height: 42, label: "予約注文番号" }],
      unresolved: [target],
    });
  });

  it("句点のような小さい文字が多くても、ほかの文字を塗り残さない", () => {
    const text: PageText = {
      lines: [
        {
          chars: [
            { text: "J", box: { x: 100, y: 100, width: 14, height: 20 } },
            { text: ".", box: { x: 116, y: 117, width: 3, height: 3 } },
            { text: "R", box: { x: 122, y: 100, width: 18, height: 20 } },
            { text: ".", box: { x: 142, y: 117, width: 3, height: 3 } },
          ],
        },
      ],
    };
    const covered = [{ x: 96, y: 96, width: 53, height: 28, label: "個人情報" }];

    expect(locateMaskingTargets(text, [{ lineIndex: 0, text: "J.R.", label: "個人情報" }], PAGE)).toEqual({
      regions: covered,
      unresolved: [],
    });
    expect(
      locateMaskingOccurrence(text, { lineIndex: 0, text: "J.R.", label: "個人情報", occurrence: 1 }, PAGE),
    ).toEqual(covered);
  });

  describe("文字の位置に異常があるとき", () => {
    const value = { x: 94, y: 94, width: 4 * 20 + 12, height: 42, label: "会員番号" };
    const target: MaskingTarget = { lineIndex: 0, text: "1234", label: "会員番号" };
    const withBox = (index: number, box: TextLine["chars"][number]["box"]): PageText => {
      const { chars } = line("1234", 100);
      return { lines: [{ chars: chars.map((char, i) => (i === index ? { ...char, box } : char)) }] };
    };

    it("離れた位置を持つ文字があっても、その間は塗らない", () => {
      const { regions } = locateMaskingTargets(withBox(1, { x: 0, y: 2970, width: 20, height: 30 }), [target], PAGE);

      expect(regions).toHaveLength(2);
      expect(regions).toEqual(
        expect.arrayContaining([value, { x: 0, y: 2964, width: 26, height: 36, label: "会員番号" }]),
      );
    });

    it.each([
      { x: 0, y: 3000, width: 20, height: 0 },
      { x: 0, y: 2970, width: 0, height: 30 },
    ])("離れた位置にある、幅か高さの無い文字は塗らない（%j）", (box) => {
      expect(locateMaskingTargets(withBox(1, box), [target], PAGE).regions).toEqual([value]);
    });

    it("ページの隅まで及ぶ大きさの文字は、隣の文字の周りだけを塗り、塗り切れたと確かめられないので unresolved としても返す", () => {
      const text = withBox(3, { x: 0, y: 100, width: 180, height: 2900 });
      const { regions, unresolved } = locateMaskingTargets(text, [target], PAGE);

      expect(unresolved).toEqual([target]);
      expect(locateMaskingOccurrence(text, { ...target, occurrence: 1 }, PAGE)).toEqual([]);
      expect(regions).toHaveLength(1);
      const [region] = regions;
      expect(region.x + region.width).toBeGreaterThanOrEqual(180);
      expect(region.x).toBeGreaterThan(50);
      expect(region.y + region.height).toBeLessThan(200);
    });

    it("2 行にまたがる文字の並びは、行ごとに塗る", () => {
      const text: PageText = { lines: [{ chars: [...line("0000-12ab", 100).chars, ...line("34cd", 140).chars] }] };

      const { regions } = locateMaskingTargets(text, [{ ...target, text: "0000-12ab34cd" }], PAGE);

      expect(regions).toEqual([
        { x: 94, y: 94, width: 9 * 20 + 12, height: 42, label: "会員番号" },
        { x: 94, y: 134, width: 4 * 20 + 12, height: 42, label: "会員番号" },
      ]);
    });

    it("縦に並ぶ文字（回転したページ）は 1 つの矩形で塗る", () => {
      const text: PageText = {
        lines: [
          { chars: Array.from("1234").map((char, i) => ({ text: char, box: { x: 500, y: 100 + i * 20, width: 30, height: 20 } })) },
        ],
      };

      expect(locateMaskingTargets(text, [target], PAGE).regions).toHaveLength(1);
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
    expect(locateMaskingOccurrence(text, { ...target, occurrence }, PAGE)).toEqual([
      { x: 100 + start * 20 - 6, y: 94, width: 4 * 20 + 12, height: 42, label: "カード番号" },
    ]);
  });

  it.each([null, 0, -1, 3])("何番目かの答えが %s で、出現を区別できなければ何も返さない", (occurrence) => {
    expect(locateMaskingOccurrence(text, { ...target, occurrence }, PAGE)).toEqual([]);
  });

  it("行の中に 1 つしか無ければ、何番目かの答えが無くても返す", () => {
    const result = locateMaskingOccurrence(text, { ...target, lineIndex: 2, occurrence: null }, PAGE);

    expect(result).toMatchObject([{ x: 100 + 3 * 20 - 6, y: 194 }]);
  });

  it("示した行に無ければ、ほかの行にあっても何も返さない", () => {
    expect(locateMaskingOccurrence(text, { ...target, text: "A1", occurrence: 1 }, PAGE)).toEqual([]);
  });

  it("行を示さないときは、ページに 1 つだけあれば返し、複数あれば何も返さない", () => {
    const anywhere = { ...target, lineIndex: null };

    expect(locateMaskingOccurrence(text, { ...anywhere, text: "A1", occurrence: null }, PAGE)).toMatchObject([{ y: 144 }]);
    expect(locateMaskingOccurrence(text, { ...anywhere, occurrence: null }, PAGE)).toEqual([]);
    expect(locateMaskingOccurrence(text, { ...anywhere, occurrence: 1 }, PAGE)).toEqual([]);
  });

  it.each([
    ["空の文字列", { ...target, text: " ", occurrence: 1 }],
    ["範囲外の行番号", { ...target, lineIndex: 9, occurrence: 1 }],
  ])("%sは何も返さない", (_, invalid) => {
    expect(locateMaskingOccurrence(text, invalid, PAGE)).toEqual([]);
  });
});

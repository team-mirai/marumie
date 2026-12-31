import type { PageText } from "@/server/contexts/research-fund/domain/models/page-text";
import type { MaskingLabel } from "@/server/contexts/research-fund/domain/models/masking-label";
import { findRepeatedNumberTargets } from "@/server/contexts/research-fund/domain/services/repeated-number-finder";

function page(...texts: string[]): PageText {
  return {
    lines: texts.map((text, row) => ({
      chars: Array.from(text).map((char, index) => ({
        text: char,
        box: { x: index * 20, y: row * 50, width: 20, height: 30 },
      })),
    })),
  };
}

function found(value: string, texts: string[], label: MaskingLabel = "予約番号"): string[] {
  return findRepeatedNumberTargets(page(...texts), [{ lineIndex: 0, text: value, label }]).map(({ text }) => text);
}

describe("findRepeatedNumberTargets", () => {
  it("見出しの無い場所に書かれた同じ番号を、位置と元の種類を付けて選ぶ", () => {
    const targets = findRepeatedNumberTargets(page("領収書", "控え AB1234 様"), [
      { lineIndex: 5, text: "AB1234", label: "予約番号" },
    ]);

    expect(targets).toEqual([{ lineIndex: 1, start: 2, text: "AB1234", label: "予約番号" }]);
  });

  it("より長い英数字の一部に含まれていれば、その全体を選ぶ", () => {
    expect(found("AB1234", ["AB1234567890123", "No.99AB1234-01", "（ZAB1234）"])).toEqual([
      "AB1234567890123",
      "99AB1234-01",
      "ZAB1234",
    ]);
  });

  it("全角・半角、大文字・小文字、ハイフンの有無が違っても選ぶ", () => {
    expect(found("AB-12345", ["ＡＢ１２３４５", "ab12345", "AB‐123-45"])).toEqual(["AB12345", "ab12345", "AB-123-45"]);
  });

  it("英字だけの番号は、大文字・小文字も同じものだけを選ぶ（英単語を巻き込まない）", () => {
    expect(found("TICKET", ["e-Ticket Receipt"])).toEqual([]);
    expect(found("ZKWPLM", ["Ref ZKWPLM", "ZKWPLM01"])).toEqual(["ZKWPLM", "ZKWPLM01"]);
  });

  it("空白で区切られた番号は、空白の有無が違っても選ぶ", () => {
    expect(found("4418 0073 2659", ["441800732659", "4418-0073-2659", "4418 0073 2659"])).toEqual([
      "441800732659",
      "4418-0073-2659",
      "4418 0073 2659",
    ]);
  });

  it("ハイフンで区切られた番号は、同じ位置が空白に変わっていても選ぶ", () => {
    expect(found("AB-123456", ["控え AB 123456", "控え AB-123456", "控え AB123456"])).toEqual([
      "AB 123456",
      "AB-123456",
      "AB123456",
    ]);
    expect(found("AB-123456", ["控え AB 123 456"])).toEqual([]);
  });

  it("「円」「ドル」で始まる店名の前にある番号は選ぶ", () => {
    expect(found("12345678", ["振込 12345678 円山店", "振込 12345678 ドルチェ"])).toEqual(["12345678", "12345678"]);
  });

  it("空白で離れた別々の数字は、つなげると一致しても選ばない", () => {
    expect(found("123456", ["数量 12 3456"])).toEqual([]);
  });

  it.each([
    ["金額", "123456", ["¥123456", "123456円", "123456 円", "123456円税込", "123456 ドル", "合計 123456", "￥123,456"]],
    ["日付", "20261003", ["2026-10-03", "2026/10/03", "20261003"]],
    ["電話番号", "0312345678", ["TEL 0312345678", "03-1234-5678", "電話 03 1234 5678"]],
    ["電話番号の一部", "12345678", ["03-1234-5678", "TEL:0312345678", "+81-3-1234-5678"]],
    ["登録番号", "1234567890123", ["登録番号 T1234567890123", "T1234567890123", "法人番号 1234567890123"]],
    ["登録番号の一部", "345678", ["登録番号 T1234567890123"]],
    ["郵便番号", "1234567", ["〒123-4567", "郵便番号 123-4567", "郵便番号：1234567"]],
  ])("%sは、数字の並びが一致しても選ばない", (_, value, texts) => {
    expect(found(value, texts)).toEqual([]);
  });

  it("長い英数字の一部が日付の形でも、その全体を選ぶ", () => {
    expect(found("AB1234", ["控え AB1234_20261003", "20261003_AB1234"])).toEqual([
      "AB1234_20261003",
      "20261003_AB1234",
    ]);
  });

  it("郵便番号と同じ数字の並びでも、見出しが違えば選ぶ", () => {
    expect(found("1234567", ["追跡番号 123-4567"])).toEqual(["123-4567"]);
  });

  it("カード番号でなければ、続いた X も番号の文字として数える", () => {
    expect(found("XX1234", ["控え XX1234"], "取引番号")).toEqual(["XX1234"]);
  });

  it("電話番号と同じ行にある番号は選ぶ", () => {
    expect(found("12345678", ["TEL 03-9999-0000 12345678"])).toEqual(["12345678"]);
  });

  it("英数字 5 文字以下の番号と、伏せ字を除くと 5 文字以下になるカード番号は探さない", () => {
    expect(found("12345", ["12345", "9912345"])).toEqual([]);
    expect(found("A-1234", ["A-1234"])).toEqual([]);
    expect(found("************1234", ["************1234"], "カード番号")).toEqual([]);
    expect(found("XXXX-XXXX-XXXX-1234", ["XXXX-XXXX-XXXX-1234"], "カード番号")).toEqual([]);
  });

  it("氏名・住所・地名・電話番号などは探さない", () => {
    for (const label of ["氏名", "住所", "地名", "電話番号", "カード名義", "個人情報"] as const)
      expect(found("AB12345", ["AB12345"], label)).toEqual([]);
    expect(found("青空みどり", ["青空みどり"], "お客様番号")).toEqual([]);
  });

  it("長い英数字の行でも時間がかからない", () => {
    const started = Date.now();
    expect(found("AB1234", ["1".repeat(50000), `${"1".repeat(50000)}AB1234`])).toHaveLength(1);
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

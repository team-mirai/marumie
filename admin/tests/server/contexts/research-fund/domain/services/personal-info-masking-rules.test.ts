import type { PageText, TextLine } from "@/server/contexts/research-fund/domain/models/page-text";
import { locateMaskingTargets } from "@/server/contexts/research-fund/domain/services/masking-target-locator";
import { findRuleMaskingTargets } from "@/server/contexts/research-fund/domain/services/personal-info-masking-rules";

/** 1 文字 20 画素幅・高さ 30 画素で、x = 100 から左詰めで並べた行 */
function line(text: string, y = 100): TextLine {
  return {
    chars: Array.from(text).map((char, index) => ({
      text: char,
      box: { x: 100 + index * 20, y, width: 20, height: 30 },
    })),
  };
}

function page(...texts: string[]): PageText {
  return { lines: texts.map((text, index) => line(text, 100 + index * 50)) };
}

/** 規則が選んだ文字列（行番号付き） */
function selected(...texts: string[]): { lineIndex: number | null; text: string }[] {
  return findRuleMaskingTargets(page(...texts)).map(({ lineIndex, text }) => ({ lineIndex, text }));
}

/** 規則が選んだ文字列だけ */
function values(...texts: string[]): string[] {
  return findRuleMaskingTargets(page(...texts)).map((target) => target.text);
}

describe("findRuleMaskingTargets", () => {
  describe("メールアドレス", () => {
    it("塗る", () => {
      expect(values("E-mail: taro.yamada+receipt@example.co.jp 様")).toEqual([
        "taro.yamada+receipt@example.co.jp",
      ]);
    });

    it("全角で読み取られたものも塗る", () => {
      expect(values("ｔａｒｏ＠ｅｘａｍｐｌｅ．ｃｏｍ")).toEqual(["taro@example.com"]);
    });

    it("長い英数字の続きに続くアドレスも塗り、長い英数字の行でも時間がかからない", () => {
      const run = "1".repeat(50000);
      const started = Date.now();
      expect(values(run)).toEqual([]);
      expect(Date.now() - started).toBeLessThan(1000);
      expect(values(`${run} a@b.co`)).toEqual(["a@b.co"]);
    });

    it("@ を含むだけの文字列（ドメインが無いもの）は塗らない", () => {
      expect(values("@ 1,200円 × 3", "Twitter @taro")).toEqual([]);
    });
  });

  describe("携帯電話の番号", () => {
    it.each([
      ["TEL 090-1234-5678", "090-1234-5678"],
      ["携帯 08012345678", "08012345678"],
      ["070 1234 5678", "070 1234 5678"],
      ["090（1234）5678", "090(1234)5678"],
      ["０８０ー１２３４ー５６７８", "080ー1234ー5678"],
      ["090−1234−5678", "090-1234-5678"],
      ["+81 90-1234-5678", "+81 90-1234-5678"],
      ["携帯 090 - 1234 - 5678", "090 - 1234 - 5678"],
      ["(090) 1234-5678", "090) 1234-5678"],
    ])("区切り文字の有無を問わず塗る: %s", (text, expected) => {
      expect(values(text)).toEqual([expected]);
    });

    it("固定電話・フリーダイヤル・長い数字の一部は塗らない", () => {
      expect(
        values("TEL 03-1234-5678", "0120-123-456", "伝票番号 1090123456789", "050-1234-5678"),
      ).toEqual([]);
    });
  });

  describe("カード番号", () => {
    it.each([
      ["カード 4111-1111-1111-1111", "4111-1111-1111-1111"],
      ["4111 1111 1111 1111", "4111 1111 1111 1111"],
      ["4111111111111111", "4111111111111111"],
      ["AMEX 3782 822463 10005", "3782 822463 10005"],
      ["****-****-****-1234", "****-****-****-1234"],
      ["XXXX XXXX XXXX 1234", "XXXX XXXX XXXX 1234"],
      ["411111******1234", "411111******1234"],
      ["＊＊＊＊＊＊＊＊＊＊＊＊１２３４", "************1234"],
      ["411111-******-1234", "411111-******-1234"],
      ["411111-****-**1234", "411111-****-**1234"],
      ["4111 11** **** 1234", "4111 11** **** 1234"],
      ["4000 0000 0000 0000 006", "4000 0000 0000 0000 006"],
      ["4111 1111 1111 1111 2024年", "4111 1111 1111 1111"],
      ["4111 1111 1111 1111 123円", "4111 1111 1111 1111"],
    ])("番号の全体・一部が伏せられた形を塗る: %s", (text, expected) => {
      expect(values(text)).toContain(expected);
    });

    it("伏せ字に続く末尾 4 桁を塗る", () => {
      expect(values("ご利用カード VISA ****1234")).toEqual(["****1234"]);
    });

    it("末尾 4 桁を示す言葉に続く 4 桁は、言葉を塗らず数字だけを塗る", () => {
      expect(values("カード末尾 5678")).toEqual(["5678"]);
      expect(values("下4桁：９８７６")).toEqual(["9876"]);
      expect(values("Card ending in 4321")).toEqual(["4321"]);
    });

    it("発行元のインボイス登録番号（T と 13 桁の数字）は塗らない", () => {
      expect(values("登録番号 T1234567890123", "登録番号：T 1234567890123", "T-1234-5678-9012-3")).toEqual([]);
    });

    it("チェックディジットの合わない長い数字（伝票番号など）や JAN コードは塗らない", () => {
      expect(values("伝票番号 1234567890123456", "4901234567894", "2024-1234-5678-9012")).toEqual([]);
    });

    it("全て伏せられたもの・伏せ字が 1 つだけのものは塗らない", () => {
      expect(values("****-****-****-****", "*1234 軽減税率対象")).toEqual([]);
    });

    it("区切りの位置が決まった形に当てはまらない番号は、伏せ字を含むものだけを塗る", () => {
      expect(values("411111-1111-111111", "1234-56-7890-123456")).toEqual([]);
    });

    it("手前の短い数字に続くカード番号も塗る", () => {
      expect(values("1 4111-1111-1111-1111")).toEqual(["4111-1111-1111-1111"]);
    });
  });

  describe("見出しに続く値", () => {
    it.each([
      ["予約番号：ABC123456", "ABC123456"],
      ["ご予約番号 1234-5678", "1234-5678"],
      ["照会番号 20240401-0012", "20240401-0012"],
      ["航空券番号 131 2345678901", "131 2345678901"],
      ["予約注文番号: 503-1234567-1234567", "503-1234567-1234567"],
      ["RESERVATION CODE: XYZABC", "XYZABC"],
      ["Reservation Code ab12cd", "ab12cd"],
      ["お客様番号 12 3456 7890 1", "12 3456 7890 1"],
      ["お客さま番号：0012345678", "0012345678"],
      ["会員番号 M-00012345", "M-00012345"],
      ["Agreement No. AG-2024-0001", "AG-2024-0001"],
      ["Serial No.: SN12345678", "SN12345678"],
      ["S/N C02XK1ABCD12", "C02XK1ABCD12"],
      ["シリアル番号 ABCD-1234-EFGH", "ABCD-1234-EFGH"],
      ["口座番号 1234567", "1234567"],
      ["カード名義 TARO YAMADA", "TARO YAMADA"],
      ["会員名：山田 太郎 様", "山田 太郎"],
      ["【予約番号】RSV0001", "RSV0001"],
    ])("見出しを塗らず、値だけを塗る: %s", (text, expected) => {
      expect(values(text)).toEqual([expected]);
    });

    it("口座の種別は塗らず、口座番号の数字だけを塗る", () => {
      expect(values("口座番号 普通 7654321")).toEqual(["7654321"]);
    });

    it("空白で区切られた口座番号は、全体を塗る", () => {
      expect(values("口座番号 123 4567", "口座番号 普通 1234 567")).toEqual(["123 4567", "1234 567"]);
    });

    it("空白で区切られた口座番号に句読点が続いても全体を塗り、後ろの金額は巻き込まない", () => {
      expect(
        values(
          "口座番号 1234 567。",
          "口座番号 1234 567、残高1234円",
          "口座番号 1234 1234円",
          "口座番号 1234 567,890円",
        ),
      ).toEqual(["1234 567", "1234 567", "1234", "1234"]);
    });

    it("空白で区切られた口座番号の句点の直後に数字が続いても、口座番号の全体を塗る", () => {
      expect(values("口座番号 1234 567。1234円")).toEqual(["1234 567"]);
    });

    it("見出しの後に値が無く別の見出しが続くときは、その見出しを値として塗らない", () => {
      expect(selected("カード名義", "会員番号 12345678")).toEqual([{ lineIndex: 1, text: "12345678" }]);
      expect(values("カード名義 会員番号 12345678")).toEqual(["12345678"]);
    });

    it("同じ行の別の見出しと値は、値に巻き込まない", () => {
      expect(values("会員名 山田太郎 会員番号 12345678").sort()).toEqual(["12345678", "山田太郎"]);
      expect(values("予約番号 RSV-0001 合計 ¥12,000")).toEqual(["RSV-0001"]);
    });

    it("見出しが行末にあれば、次の行の先頭の値を塗る", () => {
      expect(selected("お客様番号", "1234567890 4月分")).toEqual([{ lineIndex: 1, text: "1234567890" }]);
    });

    it("見出しの次の行が日付なら、年の数字を番号として塗らない", () => {
      expect(values("予約番号", "2024年3月1日", "お客様番号 1234円")).toEqual([]);
      expect(selected("予約番号", "2024-0301 3月分")).toEqual([{ lineIndex: 1, text: "2024-0301" }]);
      expect(values("予約番号 AB1234日時: 2024年3月1日")).toEqual(["AB1234"]);
    });

    it("番号の一部になっている見出しの文字（SERIAL など）では値を切らない", () => {
      expect(values("Serial No.: SERIAL-1234")).toEqual(["SERIAL-1234"]);
      expect(values("Serial No.: 1234-SERIAL-5678")).toEqual(["1234-SERIAL-5678"]);
      expect(values("予約番号 RSV-0001 SERIAL 12345678").sort()).toEqual(["12345678", "RSV-0001"]);
    });

    it("値が短いもの・英単語・日本語の説明は塗らない", () => {
      expect(
        values("予約番号 12", "Serial number unknown", "会員番号 なし", "照会番号を控えてください"),
      ).toEqual([]);
    });

    it("見出しを含まない英単語の一部では一致しない", () => {
      expect(values("Serialized 1234567")).toEqual([]);
    });

    it("口座の残高は塗らない", () => {
      expect(values("お取引後の残高 1,234,567円", "残高 ¥ 98,765,432")).toEqual([]);
    });
  });

  it("規則で選んだ文字列は、読み取った文字の位置で値の範囲だけに塗れる（見出しは塗らない）", () => {
    const text = page("お客様番号 12 3456 7890");

    const located = locateMaskingTargets(text, findRuleMaskingTargets(text), { width: 2000, height: 3000 });

    // 「お客様番号 」の 6 文字の後ろから最後の文字まで（余白は 6 画素）
    expect(located).toEqual({
      regions: [{ x: 100 + 6 * 20 - 6, y: 94, width: 12 * 20 + 12, height: 42 }],
      unresolved: [],
    });
  });

  it("規則で選んだ箇所だけを塗り、同じ行にある同じ文字列（残高など）は塗らない", () => {
    const text = page("カード末尾 1234 残高 1234円");

    const located = locateMaskingTargets(text, findRuleMaskingTargets(text), { width: 2000, height: 3000 });

    // 「カード末尾 」の 6 文字の後ろの 4 文字だけ
    expect(located).toEqual({
      regions: [{ x: 100 + 6 * 20 - 6, y: 94, width: 4 * 20 + 12, height: 42 }],
      unresolved: [],
    });
  });

  it("半角カナで読み取られた名義も、規則が選んだ行の値の範囲に塗る（別の行の同じ名前に取り違えない）", () => {
    const text = page("カード名義 ﾔﾏﾀﾞ ﾀﾛｳ", "参照 ヤマダ タロウ");

    const located = locateMaskingTargets(text, findRuleMaskingTargets(text), { width: 2000, height: 3000 });

    // 1 行目の「カード名義 」の 6 文字の後ろから、最後の文字（ｳ）まで
    expect(located).toEqual({
      regions: [{ x: 100 + 6 * 20 - 6, y: 94, width: 8 * 20 + 12, height: 42 }],
      unresolved: [],
    });
  });

  it("何も当てはまらない書類では何も選ばない", () => {
    expect(values("領収書", "株式会社さくら商店 様", "2024年4月1日", "合計 ¥3,300", "TEL 03-1234-5678")).toEqual([]);
  });
});

import type { PageText, TextLine } from "@/server/contexts/research-fund/domain/models/page-text";
import { locateMaskingTargets } from "@/server/contexts/research-fund/domain/services/masking-target-locator";
import { findRuleMaskingTargets } from "@/server/contexts/research-fund/domain/services/personal-info-masking-rules";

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

function selected(...texts: string[]): { lineIndex: number | null; text: string }[] {
  return findRuleMaskingTargets(page(...texts)).map(({ lineIndex, text }) => ({ lineIndex, text }));
}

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
      ["０８０－１２３４－５６７８", "080-1234-5678"],
      ["090−1234−5678", "090-1234-5678"],
    ])("区切り文字の有無を問わず塗る: %s", (text, expected) => {
      expect(values(text)).toEqual([expected]);
    });

    it("固定電話・フリーダイヤル・長い数字の一部は塗らない", () => {
      expect(
        values("TEL 03-1234-5678", "0120-123-456", "商品 1090123456789", "050-1234-5678"),
      ).toEqual([]);
    });
  });

  describe("カード番号", () => {
    it("「カード番号」の見出しに続く番号は、伏せ字を含むものも塗る", () => {
      expect(
        values(
          "カード番号 4111-1111-1111-1111",
          "カード番号：**** **** **** 1234",
          "カード番号 ************1234",
          "カード番号 XXXX XXXX XXXX 1234",
          "カード番号 ●●●● ●●●● ●●●● 1234",
        ),
      ).toEqual([
        "4111-1111-1111-1111",
        "**** **** **** 1234",
        "************1234",
        "XXXX XXXX XXXX 1234",
        "●●●● ●●●● ●●●● 1234",
      ]);
    });

    it("見出しの無い数字の並びは、カード番号に似ていても塗らない（LLM に任せる）", () => {
      expect(values("管理番号 4111-1111-1111-1111", "VISA ****1234", "登録番号 T1234567890123")).toEqual([]);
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
      expect(values("口座番号 1234円 残高", "口座番号", "1234円 残高")).toEqual([]);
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
      expect(values("予約番号", "2024/03/01日付", "予約番号", "2024_03_01日付")).toEqual([]);
      expect(selected("予約番号", "2024-0301 3月分")).toEqual([{ lineIndex: 1, text: "2024-0301" }]);
      expect(values("予約番号 AB1234日時: 2024年3月1日")).toEqual(["AB1234"]);
      expect(values("カード番号 ****1234日時: 2024年3月1日")).toEqual(["****1234"]);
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

  it("カード名義の次の行にある 3 文字の氏名は、敬称が付いていても塗る", () => {
    expect(selected("カード名義", "林太郎 様")).toEqual([{ lineIndex: 1, text: "林太郎" }]);
    expect(selected("カード名義", "林太郎")).toEqual([{ lineIndex: 1, text: "林太郎" }]);
  });

  describe("書類や取引を特定する番号", () => {
    it.each([
      ["発行番号 No.A12345678", "A12345678", "書類番号"],
      ["発行番号A12345678", "A12345678", "書類番号"],
      ["発行番号（No.）A12345678", "A12345678", "書類番号"],
      ["発行No.A12345678", "A12345678", "書類番号"],
      ["領収書番号：0012-345", "0012-345", "書類番号"],
      ["領収証№ 004512", "004512", "書類番号"],
      ["領収書 No.123", "123", "書類番号"],
      ["請求書番号 INV/2026/001", "INV/2026/001", "書類番号"],
      ["ご請求金額（請求番号 INV-0001）¥12,345", "INV-0001", "書類番号"],
      ["伝票番号 00731", "00731", "書類番号"],
      ["Invoice No. INV-0093-2217", "INV-0093-2217", "書類番号"],
      ["INVOICE NUMBER: 88120034", "88120034", "書類番号"],
      ["Receipt #2204-8817", "2204-8817", "書類番号"],
      ["ご注文番号: 503-0000418-7726350", "503-0000418-7726350", "取引番号"],
      ["Order No. D01-5512", "D01-5512", "取引番号"],
      ["受付番号 12", "12", "取引番号"],
      ["承認番号 064218", "064218", "取引番号"],
      ["お問い合わせ番号 4418-0073-2659", "4418-0073-2659", "取引番号"],
      ["お問合せNo. 4418 0073 2659", "4418 0073 2659", "取引番号"],
      ["送り状番号 441800732659", "441800732659", "取引番号"],
      ["追跡番号 441800732659", "441800732659", "取引番号"],
      ["受付番号 12345 2026-09-14", "12345", "取引番号"],
      ["領収証№AB123456", "AB123456", "書類番号"],
      ["発行番号№AB123456", "AB123456", "書類番号"],
      ["お客様№AB123456", "AB123456", "お客様番号"],
      ["Tracking Number: 1Z 999 AA1 01 2345 6784", "1Z 999 AA1 01 2345 6784", "取引番号"],
      ["注文番号 12345 A4 コピー用紙", "12345", "取引番号"],
      ["注文番号 ABCDE 12345", "ABCDE 12345", "取引番号"],
      ["注文番号 12345 1234 円", "12345", "取引番号"],
      ["注文番号 12345 JPY 1,000", "12345", "取引番号"],
      ["注文番号 12345 1234 円（税込）", "12345", "取引番号"],
      ["注文番号 12345 1234 円税込", "12345", "取引番号"],
      ["受付番号 123456 円山店", "123456", "取引番号"],
      ["受付番号 123456円山店", "123456", "取引番号"],
      ["受付番号 123456 ドルチェ", "123456", "取引番号"],
    ])("規則で隠す: %s", (text, value, label) => {
      expect(findRuleMaskingTargets(page(text)).map((target) => [target.text, target.label])).toEqual([
        [value, label],
      ]);
    });

    it("見出しの次の行にある番号も隠す", () => {
      expect(selected("請求書番号", "K-260529-07")).toEqual([{ lineIndex: 1, text: "K-260529-07" }]);
      expect(selected("受付番号", "12")).toEqual([{ lineIndex: 1, text: "12" }]);
    });

    it.each([
      ["登録番号 T1234567890123"],
      ["法人番号 1234567890123"],
      ["No. 12345678"],
      ["№ 12345678"],
      ["店番号 0123 レジ番号 0004"],
      ["便名 SR517"],
      ["型番 AB-1234"],
      ["領収書等番号 12-3"],
      ["請求書番号 登録番号 T1234567890123"],
      ["Invoice No. Page 1 of 2"],
      ["INVOICE NO. PAGE 1 OF 2"],
      ["INVOICE NO. DATE 20261003"],
      ["Order Notes2023"],
      ["注文番号（10桁）"],
    ])("規則では隠さない: %s", (text) => {
      expect(values(text)).toEqual([]);
    });

    it("見出しの次の行が、登録番号・日付・金額・品目の行なら隠さない", () => {
      expect(values("請求書番号", "T1234567890123")).toEqual([]);
      expect(values("発行番号", "2026/10/03")).toEqual([]);
      expect(values("発行番号", "2026.10.03")).toEqual([]);
      expect(values("発行番号", "2026年10月3日")).toEqual([]);
      expect(values("発行番号", "2026-10-03")).toEqual([]);
      expect(values("注文番号", "1,234円")).toEqual([]);
      expect(values("注文番号", "1234 円")).toEqual([]);
      expect(values("注文番号", "1234 円税込")).toEqual([]);
      expect(values("注文番号", "1234円 領収")).toEqual([]);
      expect(values("注文番号", "1234 ドル")).toEqual([]);
      expect(values("注文番号", "1234 JPY")).toEqual([]);
      expect(values("注文番号", "1 コーヒー")).toEqual([]);
    });
  });

  it("規則で選んだ文字列は、読み取った文字の位置で値の範囲だけに塗れる（見出しは塗らない）", () => {
    const text = page("お客様番号 12 3456 7890");

    const located = locateMaskingTargets(text, findRuleMaskingTargets(text), { width: 2000, height: 3000 });

    expect(located).toEqual({
      regions: [{ x: 100 + 6 * 20 - 6, y: 94, width: 12 * 20 + 12, height: 42, label: "お客様番号" }],
      unresolved: [],
    });
  });

  it("「№」に続く番号も、値の範囲だけに塗れる", () => {
    const text = page("領収証№AB123456");

    const located = locateMaskingTargets(text, findRuleMaskingTargets(text), { width: 2000, height: 3000 });

    expect(located).toEqual({
      regions: [{ x: 100 + 4 * 20 - 6, y: 94, width: 8 * 20 + 12, height: 42, label: "書類番号" }],
      unresolved: [],
    });
  });

  it("規則で選んだ箇所だけを塗り、同じ行にある同じ文字列（残高など）は塗らない", () => {
    const text = page("会員番号 1234 残高 1234円");

    const located = locateMaskingTargets(text, findRuleMaskingTargets(text), { width: 2000, height: 3000 });

    expect(located).toEqual({
      regions: [{ x: 100 + 5 * 20 - 6, y: 94, width: 4 * 20 + 12, height: 42, label: "会員番号" }],
      unresolved: [],
    });
  });

  it("半角カナで読み取られた名義も、規則が選んだ行の値の範囲に塗る（別の行の同じ名前に取り違えない）", () => {
    const text = page("カード名義 ﾔﾏﾀﾞ ﾀﾛｳ", "参照 ヤマダ タロウ");

    const located = locateMaskingTargets(text, findRuleMaskingTargets(text), { width: 2000, height: 3000 });

    expect(located).toEqual({
      regions: [{ x: 100 + 6 * 20 - 6, y: 94, width: 8 * 20 + 12, height: 42, label: "カード名義" }],
      unresolved: [],
    });
  });

  it("何も当てはまらない書類では何も選ばない", () => {
    expect(values("領収書", "株式会社さくら商店 様", "2024年4月1日", "合計 ¥3,300", "TEL 03-1234-5678")).toEqual([]);
  });
});

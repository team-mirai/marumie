import { MASKING_LABELS, MaskingLabelPolicy } from "@/server/contexts/research-fund/domain/models/masking-label";

describe("MaskingLabelPolicy.fromAnswer", () => {
  it.each(MASKING_LABELS)("一覧の名前「%s」はそのまま返す", (label) => {
    expect(MaskingLabelPolicy.fromAnswer(label)).toBe(label);
  });

  it("名前を含む答えは、その名前に直す", () => {
    expect(MaskingLabelPolicy.fromAnswer("議員の電話番号")).toBe("電話番号");
    expect(MaskingLabelPolicy.fromAnswer("宿泊者の住所")).toBe("住所");
    expect(MaskingLabelPolicy.fromAnswer("ログイン ＩＤ")).toBe("ログインID");
  });

  it("複数の名前を含むときは、最も長い名前にする", () => {
    expect(MaskingLabelPolicy.fromAnswer("予約注文番号")).toBe("予約注文番号");
    expect(MaskingLabelPolicy.fromAnswer("カード名義人")).toBe("カード名義");
  });

  it("どの名前も含まない答えは「個人情報」にする", () => {
    expect(MaskingLabelPolicy.fromAnswer("顧客の情報")).toBe("個人情報");
    expect(MaskingLabelPolicy.fromAnswer("")).toBe("個人情報");
  });
});

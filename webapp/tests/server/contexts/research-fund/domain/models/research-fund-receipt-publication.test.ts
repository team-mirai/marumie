import {
  discloseReceipt,
  ReceiptDisclosure,
} from "@/server/contexts/research-fund/domain/models/research-fund-receipt-publication";

describe("discloseReceipt", () => {
  const expense = {
    id: "1",
    hasReceipt: true,
    receiptReady: true,
    receiptMime: "application/pdf",
  };

  it("領収書を公開している間は、領収書の情報をそのまま返す", () => {
    expect(discloseReceipt(expense, true)).toEqual(expense);
  });

  it("領収書の公開を止めている間は、書類が付いていても領収書なしとして返す", () => {
    expect(discloseReceipt(expense, false)).toEqual({
      id: "1",
      hasReceipt: false,
      receiptReady: false,
      receiptMime: null,
    });
  });

  it("公開を止めても元の明細は書き換えない", () => {
    discloseReceipt(expense, false);

    expect(expense.hasReceipt).toBe(true);
  });
});

describe("ReceiptDisclosure.disclosedKeyOf", () => {
  const confirmedAt = new Date("2026-12-01T00:00:00.000Z");

  it.each([
    ["未作成", "pending", null, null, null],
    ["作り直しの依頼中（前の公開領収書が残っている）", "pending", "masked-1", null, null],
    ["作成中", "running", "masked-1", null, null],
    ["失敗", "failed", "masked-1", null, null],
    ["作成済み・未確認", "succeeded", "masked-1", null, null],
    ["作成済み・確認済み", "succeeded", "masked-1", confirmedAt, "masked-1"],
    ["確認の記録だけが残った失敗", "failed", "masked-1", confirmedAt, null],
  ] as const)("%s の書類で、公開サイトに領収書を出すかを決める", (_label, maskingStatus, maskedKey, maskingConfirmedAt, expected) => {
    expect(
      ReceiptDisclosure.disclosedKeyOf({ maskingStatus, maskedKey, maskingConfirmedAt }),
    ).toBe(expected);
  });

  it("書類の無い仕訳は、出す領収書が無い", () => {
    expect(ReceiptDisclosure.disclosedKeyOf(null)).toBeNull();
  });
});

import {
  BS_CATEGORIES,
  CASH_ACCOUNTS,
  RECEIVABLE_ACCOUNTS,
  REFUNDABLE_INCOME_ACCOUNTS,
} from "@/shared/accounting/account-category";

describe("貸借対照表の資産科目", () => {
  const assets = Object.entries(BS_CATEGORIES)
    .filter(([, { type }]) => type === "asset")
    .map(([account]) => account);

  it("仮払金・立替金は現金の一時的な振替として扱い、現金類にも債権にも計上しない", () => {
    expect(
      assets.filter((account) => !CASH_ACCOUNTS.has(account) && !RECEIVABLE_ACCOUNTS.has(account)),
    ).toEqual(["仮払金", "立替金"]);
  });

  it("現金類は残高スナップショットで計上するので、取引の残高で計上する債権と重ならない", () => {
    expect([...CASH_ACCOUNTS].filter((account) => RECEIVABLE_ACCOUNTS.has(account))).toEqual([]);
  });
});

describe("借方に来たときに収入から差し引く科目", () => {
  it("借入金は返金ではなく返済なので含めない", () => {
    expect(REFUNDABLE_INCOME_ACCOUNTS).toContain("個人からの寄附");
    expect(REFUNDABLE_INCOME_ACCOUNTS).not.toContain("借入金");
  });
});

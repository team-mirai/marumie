import { PreviewTransaction } from "@/server/contexts/data-import/domain/models/preview-transaction";

// モックデータの作成用ヘルパー
const createMockPreviewTransaction = (overrides: Partial<PreviewTransaction> = {}): PreviewTransaction => ({
  political_organization_id: "org-1",
  transaction_no: "T001",
  transaction_date: new Date("2025-08-15"),
  transaction_type: "expense",
  debit_account: "政治活動費",
  debit_sub_account: undefined,
  debit_amount: 100000,
  credit_account: "現金",
  credit_sub_account: undefined,
  credit_amount: 100000,
  description: undefined,
  label: undefined,
  friendly_category: "支出",
  category_key: "political-activity",
  hash: "",
  status: "insert",
  errors: [],
  ...overrides,
});

describe("PreviewTransaction.isSaveable", () => {
  it.each([
    ["insert", "expense", true],
    ["update", "income", true],
    ["skip", "expense", false],
    ["invalid", "expense", false],
    ["insert", null, false],
    ["update", null, false],
  ] as const)("状態 %s・取引種別 %s の行は保存してよいか: %s", (status, transactionType, expected) => {
    expect(
      PreviewTransaction.isSaveable(
        createMockPreviewTransaction({ status, transaction_type: transactionType }),
      ),
    ).toBe(expected);
  });
});

describe("PreviewTransaction.isDeletable", () => {
  it.each([
    ["delete", "existing-1", true],
    ["delete", undefined, false],
    ["update", "existing-1", false],
  ] as const)("状態 %s・既存の取引 %s の行は削除してよいか: %s", (status, existingTransactionId, expected) => {
    expect(
      PreviewTransaction.isDeletable(createMockPreviewTransaction({ status, existingTransactionId })),
    ).toBe(expected);
  });
});

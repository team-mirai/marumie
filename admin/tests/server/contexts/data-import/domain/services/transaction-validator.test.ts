import {
  TAG_REMOVED_CONFLICT_MESSAGE,
  TAG_REMOVED_DELETE_MESSAGE,
  TransactionValidator,
} from "@/server/contexts/data-import/domain/services/transaction-validator";
import { PreviewTransaction } from "@/server/contexts/data-import/domain/models/preview-transaction";

describe("TransactionValidator", () => {
  let validator: TransactionValidator;

  beforeEach(() => {
    validator = new TransactionValidator();
  });

  const createMockTransaction = (
    overrides: Partial<PreviewTransaction> = {},
  ): PreviewTransaction => ({
    political_organization_id: "org1",
    transaction_no: "1",
    transaction_date: new Date("2025-06-06"),
    transaction_type: "expense",
    debit_account: "人件費",
    debit_sub_account: undefined,
    debit_amount: 1000,
    credit_account: "普通預金",
    credit_sub_account: undefined,
    credit_amount: 1000,
    description: undefined,
    label: undefined,
    friendly_category: "テストカテゴリ",
    category_key: "personnel",
    hash: "test-hash",
    status: "insert",
    errors: [],
    ...overrides,
  });

  describe("validatePreviewTransactions", () => {
    it("should not modify valid transactions", () => {
      const transactions = [
        createMockTransaction({
          debit_account: "人件費",
          credit_account: "普通預金",
        }),
        createMockTransaction({
          debit_account: "普通預金",
          credit_account: "個人からの寄附",
          transaction_type: "income",
        }),
      ];

      const result = validator.validatePreviewTransactions(transactions);

      expect(result[0].status).toBe("insert");
      expect(result[0].errors).toHaveLength(0);
      expect(result[1].status).toBe("insert");
      expect(result[1].errors).toHaveLength(0);
    });

    it("should not mark newly enabled BS accounts as invalid", () => {
      const transactions = [
        createMockTransaction({
          debit_account: "事務所費",
          credit_account: "仮払金",
          transaction_type: "non_cash_journal",
        }),
        createMockTransaction({
          debit_account: "事務所費",
          credit_account: "立替金",
          transaction_type: "non_cash_journal",
        }),
        createMockTransaction({
          debit_account: "事務所費",
          credit_account: "現金",
        }),
        createMockTransaction({
          debit_account: "現金",
          credit_account: "個人からの寄附",
          transaction_type: "income",
        }),
      ];

      const result = validator.validatePreviewTransactions(transactions);

      for (const transaction of result) {
        expect(transaction.status).toBe("insert");
        expect(transaction.errors).toHaveLength(0);
      }
    });

    it("should accept 未払金 / 未払費用 / 未収入金 as valid BS accounts", () => {
      const transactions = [
        createMockTransaction({
          debit_account: "備品・消耗品費",
          credit_account: "未払金",
        }),
        createMockTransaction({
          debit_account: "事務所費",
          credit_account: "未払費用",
        }),
        createMockTransaction({
          debit_account: "未収入金",
          credit_account: "個人からの寄附",
          transaction_type: "income",
        }),
      ];

      const result = validator.validatePreviewTransactions(transactions);

      for (const transaction of result) {
        expect(transaction.status).toBe("insert");
        expect(transaction.errors).toHaveLength(0);
      }
    });

    it("should allow empty friendly_category for non-cash journals (BS/BS)", () => {
      const transactions = [
        createMockTransaction({
          debit_account: "普通預金",
          credit_account: "未収入金",
          friendly_category: "",
          transaction_type: "non_cash_journal",
        }),
        createMockTransaction({
          debit_account: "未払費用",
          credit_account: "普通預金",
          friendly_category: "",
          transaction_type: "non_cash_journal",
        }),
      ];

      const result = validator.validatePreviewTransactions(transactions);

      for (const transaction of result) {
        expect(transaction.status).toBe("insert");
        expect(transaction.errors).toHaveLength(0);
      }
    });

    it("should still require friendly_category for cash transactions", () => {
      const transactions = [
        createMockTransaction({
          debit_account: "未収入金",
          credit_account: "個人からの寄附",
          friendly_category: "",
          transaction_type: "income",
        }),
      ];

      const result = validator.validatePreviewTransactions(transactions);

      expect(result[0].status).toBe("invalid");
      expect(result[0].errors).toContain("独自のカテゴリが設定されていません");
    });

    it("should mark the legacy account 未払金/未払費用 as invalid", () => {
      const transactions = [
        createMockTransaction({
          debit_account: "事務所費",
          credit_account: "未払金/未払費用",
        }),
        createMockTransaction({
          debit_account: "未払金/未払費用",
          credit_account: "事務所費",
        }),
      ];

      const result = validator.validatePreviewTransactions(transactions);

      expect(result[0].status).toBe("invalid");
      expect(result[0].errors).toContain('無効な貸方科目: "未払金/未払費用"');
      expect(result[1].status).toBe("invalid");
      expect(result[1].errors).toContain('無効な借方科目: "未払金/未払費用"');
    });

    it("should mark transactions as skip when duplicate", () => {
      const transactions = [
        createMockTransaction({
          transaction_no: "DUP001",
          hash: "test-hash", // 同じハッシュに設定
        }),
      ];

      const existingTransactions = [{
        id: "existing-1",
        political_organization_id: "org1",
        transaction_no: "DUP001",
        transaction_date: new Date("2025-06-06"),
        financial_year: 2025,
        transaction_type: "expense" as const,
        debit_account: "人件費",
        debit_amount: 100000,
        credit_account: "普通預金",
        credit_amount: 100000,
        description: "existing transaction",
        friendly_category: "既存カテゴリ",
        memo: "",
        category_key: "personnel",
        label: "",
        hash: "test-hash", // 同じハッシュに設定
        created_at: new Date(),
        updated_at: new Date(),
      }];

      const result = validator.validatePreviewTransactions(transactions, existingTransactions);

      expect(result[0].status).toBe("skip");
      expect(result[0].errors).toContain("重複のためスキップされます");
    });

    describe("取引No の照合は年度単位", () => {
      const createExisting = (overrides: { transaction_no: string; financial_year: number; hash: string }) => ({
        id: `existing-${overrides.financial_year}-${overrides.transaction_no}`,
        political_organization_id: "org1",
        transaction_date: new Date(`${overrides.financial_year}-06-06`),
        transaction_type: "expense" as const,
        debit_account: "人件費",
        debit_amount: 1000,
        credit_account: "普通預金",
        credit_amount: 1000,
        description: "",
        friendly_category: "テストカテゴリ",
        memo: "",
        category_key: "personnel",
        label: "",
        created_at: new Date(),
        updated_at: new Date(),
        ...overrides,
      });

      it("前年度に同じ取引No があっても、別年度の仕訳は新規と判定する", () => {
        const transactions = [
          createMockTransaction({ transaction_no: "1", transaction_date: new Date("2026-01-10"), hash: "new-hash" }),
        ];
        const existing = [createExisting({ transaction_no: "1", financial_year: 2025, hash: "old-hash" })];

        const result = validator.validatePreviewTransactions(transactions, existing);

        expect(result[0].status).toBe("insert");
        expect(result[0].existingTransactionId).toBeUndefined();
      });

      it("同じ年度・同じ取引No は内容が同じならスキップ、違えば更新と判定する", () => {
        const transactions = [
          createMockTransaction({ transaction_no: "1", transaction_date: new Date("2025-03-01"), hash: "same-hash" }),
          createMockTransaction({ transaction_no: "2", transaction_date: new Date("2025-03-01"), hash: "changed-hash" }),
        ];
        const existing = [
          createExisting({ transaction_no: "1", financial_year: 2025, hash: "same-hash" }),
          createExisting({ transaction_no: "2", financial_year: 2025, hash: "old-hash" }),
        ];

        const result = validator.validatePreviewTransactions(transactions, existing);

        expect(result[0].status).toBe("skip");
        expect(result[1].status).toBe("update");
        expect(result[1].existingTransactionId).toBe("existing-2025-2");
      });

      it("2 つの年度が混ざった仕訳は、それぞれの年度の既存取引と照合する", () => {
        const transactions = [
          createMockTransaction({ transaction_no: "1", transaction_date: new Date("2025-12-31"), hash: "hash-2025" }),
          createMockTransaction({ transaction_no: "1", transaction_date: new Date("2026-01-01"), hash: "hash-2026-changed" }),
          createMockTransaction({ transaction_no: "2", transaction_date: new Date("2026-01-05"), hash: "hash-2026-new" }),
        ];
        const existing = [
          createExisting({ transaction_no: "1", financial_year: 2025, hash: "hash-2025" }),
          createExisting({ transaction_no: "1", financial_year: 2026, hash: "hash-2026" }),
          createExisting({ transaction_no: "2", financial_year: 2025, hash: "hash-2025-2" }),
        ];

        const result = validator.validatePreviewTransactions(transactions, existing);

        expect(result[0].status).toBe("skip");
        expect(result[1].status).toBe("update");
        expect(result[1].existingTransactionId).toBe("existing-2026-1");
        expect(result[2].status).toBe("insert");
      });
    });

    it("should mark transactions as invalid for invalid debit account", () => {
      const transactions = [
        createMockTransaction({
          debit_account: "無効な借方科目",
        }),
      ];

      const result = validator.validatePreviewTransactions(transactions);

      expect(result[0].status).toBe("invalid");
      expect(result[0].errors).toContain('無効な借方科目: "無効な借方科目"');
    });

    it("should mark transactions as invalid for invalid credit account", () => {
      const transactions = [
        createMockTransaction({
          credit_account: "無効な貸方科目",
        }),
      ];

      const result = validator.validatePreviewTransactions(transactions);

      expect(result[0].status).toBe("invalid");
      expect(result[0].errors).toContain('無効な貸方科目: "無効な貸方科目"');
    });

    it("should mark transactions as invalid for missing friendly_category", () => {
      const transactions = [
        createMockTransaction({
          friendly_category: "",
        }),
      ];

      const result = validator.validatePreviewTransactions(transactions);

      expect(result[0].status).toBe("invalid");
      expect(result[0].errors).toContain("独自のカテゴリが設定されていません");
    });

    describe("タグ（独自のカテゴリ）が外された仕訳", () => {
      const existingTransaction = (overrides: Record<string, unknown> = {}) => ({
        id: "existing-1",
        political_organization_id: "org1",
        transaction_no: "1",
        transaction_date: new Date("2025-06-06"),
        financial_year: 2025,
        transaction_type: "expense" as const,
        debit_account: "人件費",
        debit_amount: 1000,
        credit_account: "普通預金",
        credit_amount: 1000,
        description: "",
        friendly_category: "テストカテゴリ",
        memo: "",
        category_key: "personnel",
        label: "",
        hash: "old-hash",
        created_at: new Date(),
        updated_at: new Date(),
        ...overrides,
      });

      it("同じ取引（団体・年度・取引No）が既にあれば削除と判定し、削除する取引の ID を持つ", () => {
        const result = validator.validatePreviewTransactions(
          [createMockTransaction({ friendly_category: "" })],
          [existingTransaction()],
        );

        expect(result[0].status).toBe("delete");
        expect(result[0].existingTransactionId).toBe("existing-1");
        expect(result[0].errors).toEqual([TAG_REMOVED_DELETE_MESSAGE]);
      });

      it("同じ取引No にタグの付いた行もある場合は、更新と削除が重ならないよう削除せず無効にする", () => {
        const result = validator.validatePreviewTransactions(
          [
            createMockTransaction({ friendly_category: "", hash: "untagged-hash" }),
            createMockTransaction({ hash: "new-hash" }),
          ],
          [existingTransaction()],
        );

        expect(result[0].status).toBe("invalid");
        expect(result[0].errors).toEqual([TAG_REMOVED_CONFLICT_MESSAGE]);
        expect(result[0].existingTransactionId).toBeUndefined();
        expect(result[1].status).toBe("update");
      });

      it("別年度に同じ取引No があっても削除せず無効にする", () => {
        const result = validator.validatePreviewTransactions(
          [createMockTransaction({ friendly_category: "" })],
          [existingTransaction({ financial_year: 2024, transaction_date: new Date("2024-06-06") })],
        );

        expect(result[0].status).toBe("invalid");
        expect(result[0].errors).toContain("独自のカテゴリが設定されていません");
      });

      it("科目にも問題がある行は、同じ取引があっても削除せず無効にする", () => {
        const result = validator.validatePreviewTransactions(
          [createMockTransaction({ friendly_category: "", debit_account: "無効な借方科目" })],
          [existingTransaction()],
        );

        expect(result[0].status).toBe("invalid");
        expect(result[0].errors).toContain("独自のカテゴリが設定されていません");
      });

      it("タグを必須としない非現金仕訳は、タグが無くても削除しない", () => {
        const result = validator.validatePreviewTransactions(
          [
            createMockTransaction({
              friendly_category: "",
              debit_account: "普通預金",
              credit_account: "未収入金",
              transaction_type: "non_cash_journal",
              hash: "old-hash",
            }),
          ],
          [existingTransaction({ debit_account: "普通預金", credit_account: "未収入金", transaction_type: "non_cash_journal" })],
        );

        expect(result[0].status).toBe("skip");
      });
    });

    it("should allow empty friendly_category for offset transactions", () => {
      const transactions = [
        createMockTransaction({
          debit_account: "相殺項目（費用）",
          friendly_category: "",
          transaction_type: "offset_expense",
        }),
        createMockTransaction({
          credit_account: "相殺項目（収入）",
          friendly_category: "",
          transaction_type: "offset_income",
        }),
      ];

      const result = validator.validatePreviewTransactions(transactions);

      expect(result[0].status).toBe("insert");
      expect(result[0].errors).toHaveLength(0);
      expect(transactions[1].status).toBe("insert");
      expect(transactions[1].errors).toHaveLength(0);
    });

    it("should preserve existing errors and add validation errors", () => {
      const transactions = [
        createMockTransaction({
          debit_account: "無効な借方科目",
          status: "invalid",
          errors: ["既存のエラー"],
        }),
      ];

      const result = validator.validatePreviewTransactions(transactions);

      expect(result[0].status).toBe("invalid");
      expect(result[0].errors).toContain("既存のエラー");
      expect(result[0].errors).toContain('無効な借方科目: "無効な借方科目"');
    });

    it("should handle multiple validation errors", () => {
      const transactions = [
        createMockTransaction({
          debit_account: "無効な借方科目",
          credit_account: "無効な貸方科目",
          friendly_category: "",
        }),
      ];

      const result = validator.validatePreviewTransactions(transactions);

      expect(result[0].status).toBe("invalid");
      expect(result[0].errors).toContain('無効な借方科目: "無効な借方科目"');
      expect(result[0].errors).toContain('無効な貸方科目: "無効な貸方科目"');
      expect(result[0].errors).toContain("独自のカテゴリが設定されていません");
    });

    it("should add validation errors even if already invalid from conversion", () => {
      const transactions = [
        createMockTransaction({
          debit_account: "無効な借方科目",
          status: "invalid",
          errors: ["変換エラー"],
        }),
      ];

      const result = validator.validatePreviewTransactions(transactions);

      expect(result[0].status).toBe("invalid");
      expect(result[0].errors).toContain("変換エラー");
      expect(result[0].errors).toContain('無効な借方科目: "無効な借方科目"');
    });

    it("変換で無効になった行は、科目とカテゴリが正しくても無効のまま理由を残す", () => {
      const transactions = [
        createMockTransaction({
          status: "invalid",
          errors: ['借方金額を解釈できません: "abc"'],
        }),
      ];

      const result = validator.validatePreviewTransactions(transactions);

      expect(result[0].status).toBe("invalid");
      expect(result[0].errors).toEqual(['借方金額を解釈できません: "abc"']);
    });

    it("should prioritize validation errors over duplicate check", () => {
      const transactions = [
        createMockTransaction({
          transaction_no: "DUP001",
          debit_account: "無効な借方科目",
        }),
      ];

      const existingTransactions = [{
        id: "existing-2",
        political_organization_id: "org1",
        transaction_no: "DUP001",
        transaction_date: new Date("2025-06-06"),
        financial_year: 2025,
        transaction_type: "expense" as const,
        debit_account: "人件費",
        debit_amount: 100000,
        credit_account: "普通預金",
        credit_amount: 100000,
        description: "existing transaction 2",
        friendly_category: "既存カテゴリ",
        memo: "",
        category_key: "personnel",
        label: "",
        hash: "existing-hash-2",
        created_at: new Date(),
        updated_at: new Date(),
      }];

      const result = validator.validatePreviewTransactions(transactions, existingTransactions);

      expect(result[0].status).toBe("invalid");
      expect(result[0].errors).toContain('無効な借方科目: "無効な借方科目"');
      // Should not contain duplicate messages since validation takes priority
      expect(result[0].errors).not.toContain("重複のためスキップされます");
    });
  });
});
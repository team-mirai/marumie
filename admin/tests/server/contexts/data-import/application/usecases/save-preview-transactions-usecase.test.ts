import { readFileSync } from "fs";
import { join } from "path";
import {
  SavePreviewTransactionsUsecase,
  type SavePreviewTransactionsInput,
} from "@/server/contexts/data-import/application/usecases/save-preview-transactions-usecase";
import {
  PreviewMfCsvUsecase,
  type PreviewMfCsvInput,
} from "@/server/contexts/data-import/application/usecases/preview-mf-csv-usecase";
import { MfCsvLoader } from "@/server/contexts/data-import/infrastructure/mf/mf-csv-loader";
import { MfRecordConverter } from "@/server/contexts/data-import/infrastructure/mf/mf-record-converter";
import type { ITransactionRepository } from "@/server/contexts/shared/domain/repositories/transaction-repository.interface";
import type { ICacheInvalidator } from "@/server/contexts/shared/domain/services/cache-invalidator.interface";
import type { CreateTransactionInput } from "@/server/contexts/shared/domain/transaction";
import { PreviewTransaction } from "@/server/contexts/data-import/domain/models/preview-transaction";

describe("SavePreviewTransactionsUsecase", () => {
  let usecase: SavePreviewTransactionsUsecase;
  let previewUsecase: PreviewMfCsvUsecase;
  let mockRepository: jest.Mocked<Pick<ITransactionRepository, 'createMany' | 'updateMany' | 'findByTransactionNos' | 'delete'>>;
  let mockCacheInvalidator: jest.Mocked<ICacheInvalidator>;

  beforeEach(() => {
    mockRepository = {
      createMany: jest.fn(),
      updateMany: jest.fn(),
      findByTransactionNos: jest.fn().mockResolvedValue([]),
      delete: jest.fn().mockResolvedValue(undefined),
    };
    mockCacheInvalidator = {
      invalidateWebappCache: jest.fn().mockResolvedValue(undefined),
    };
    usecase = new SavePreviewTransactionsUsecase(
      mockRepository as unknown as ITransactionRepository,
      mockCacheInvalidator,
    );
    previewUsecase = new PreviewMfCsvUsecase(
      mockRepository as unknown as ITransactionRepository,
      new MfCsvLoader(),
      new MfRecordConverter(),
    );
  });

  describe("execute with sample data", () => {
    it("should process sample CSV and calculate correct expense/income/other totals", async () => {
      // テスト用サンプルデータを読み込み
      const sampleCsvPath = join(__dirname, "../../../../../data/sampledata.csv");
      const csvContent = readFileSync(sampleCsvPath, "utf-8");

      // PreviewUsecaseでvalidTransactionsを取得
      const previewInput: PreviewMfCsvInput = {
        csvContent,
        politicalOrganizationId: "test-org-id",
      };
      const previewResult = await previewUsecase.execute(previewInput);

      // Repositoryのモック設定
      const capturedTransactions: CreateTransactionInput[] = [];
      mockRepository.createMany.mockImplementation(
        async (transactions) => {
          capturedTransactions.push(...transactions);
          return transactions.map(t => ({ ...t, id: 'test-id', label: t.label || '', hash: t.hash, created_at: new Date(), updated_at: new Date() }));
        }
      );

      const input: SavePreviewTransactionsInput = {
        validTransactions: previewResult.transactions,
        politicalOrganizationId: "test-org-id",
      };

      // Usecase実行
      const result = await usecase.execute(input);

      // 基本的な結果検証
      expect(result.errors).toEqual([]);
      expect(result.processedCount).toBeGreaterThan(0);
      expect(result.savedCount).toBe(result.processedCount);

      // 取引種別ごとの金額集計
      const expenseTotal = capturedTransactions
        .filter((t) => t.transaction_type === "expense")
        .reduce((sum, t) => sum + t.debit_amount, 0);

      const incomeTotal = capturedTransactions
        .filter((t) => t.transaction_type === "income")
        .reduce((sum, t) => sum + t.credit_amount, 0);

      const otherTotal = capturedTransactions
        .filter((t) => t.transaction_type === "offset_income" || t.transaction_type === "offset_expense")
        .reduce((sum, t) => sum + Math.max(t.debit_amount, t.credit_amount), 0);

      // サンプルデータから期待値を計算
      // income: 普通預金が借方（寄附収入）= 12,252,423円
      // expense: 普通預金が貸方（支出）= 10,058,725円
      // other: 普通預金以外の取引 = 0円（サンプルデータには該当なし）
      expect(incomeTotal).toBe(12252423);
      expect(expenseTotal).toBe(10058725);
      expect(otherTotal).toBe(0);

      // Repository呼び出し検証
      expect(mockRepository.createMany).toHaveBeenCalledTimes(1);
      expect(mockRepository.createMany).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            political_organization_id: "test-org-id",
            transaction_type: expect.stringMatching(/^(income|expense|offset_income|offset_expense)$/),
          }),
        ])
      );
    });

    it("should handle empty CSV content", async () => {
      const input: SavePreviewTransactionsInput = {
        validTransactions: [],
        politicalOrganizationId: "test-org-id",
      };

      const result = await usecase.execute(input);

      expect(result.processedCount).toBe(0);
      expect(result.savedCount).toBe(0);
      expect(result.skippedCount).toBe(0);
      expect(result.errors).toEqual(["有効なトランザクションがありません"]);
      expect(mockRepository.createMany).not.toHaveBeenCalled();
    });

    it("should handle repository errors gracefully", async () => {
      const sampleCsvPath = join(__dirname, "../../../../../data/sampledata.csv");
      const csvContent = readFileSync(sampleCsvPath, "utf-8");

      // PreviewUsecaseでvalidTransactionsを取得
      const previewInput: PreviewMfCsvInput = {
        csvContent,
        politicalOrganizationId: "test-org-id",
      };
      const previewResult = await previewUsecase.execute(previewInput);

      mockRepository.createMany.mockRejectedValue(
        new Error("Database connection failed")
      );

      const input: SavePreviewTransactionsInput = {
        validTransactions: previewResult.transactions,
        politicalOrganizationId: "test-org-id",
      };

      const result = await usecase.execute(input);

      expect(result.errors).toContain("データの保存中にエラーが発生しました");
      expect(result.savedCount).toBe(0);
      expect(result.cacheWarning).toBeNull();
      expect(mockCacheInvalidator.invalidateWebappCache).not.toHaveBeenCalled();
    });

    it("取引の保存後にキャッシュ無効化だけが失敗した場合は、保存エラーにせず警告として返す", async () => {
      const csvContent = `取引No,取引日,借方勘定科目,借方補助科目,借方部門,借方取引先,借方税区分,借方インボイス,借方金額,貸方勘定科目,貸方補助科目,貸方部門,貸方取引先,貸方税区分,貸方インボイス,貸方金額,摘要,仕訳メモ,タグ
1,2025/6/1,人件費,,,,,,1000,普通預金,,,,,,1000,給与支払,,人件費`;
      const previewResult = await previewUsecase.execute({ csvContent, politicalOrganizationId: "1" });
      mockRepository.createMany.mockImplementation(async (transactions) =>
        transactions.map((t, index) => ({ ...t, id: `new-id-${index}`, label: t.label || '', created_at: new Date(), updated_at: new Date() })),
      );
      mockCacheInvalidator.invalidateWebappCache.mockRejectedValue(
        new Error("DATA_REFRESH_TOKEN が設定されていないため、ウェブアプリのキャッシュをクリアできません"),
      );

      const result = await usecase.execute({
        validTransactions: previewResult.transactions,
        politicalOrganizationId: "1",
      });

      expect(result.errors).toEqual([]);
      expect(result.savedCount).toBe(1);
      expect(result.cacheWarning).toBe(
        "DATA_REFRESH_TOKEN が設定されていないため、ウェブアプリのキャッシュをクリアできません",
      );
    });

    it("取引の保存とキャッシュ無効化が成功した場合は、警告を返さない", async () => {
      const csvContent = `取引No,取引日,借方勘定科目,借方補助科目,借方部門,借方取引先,借方税区分,借方インボイス,借方金額,貸方勘定科目,貸方補助科目,貸方部門,貸方取引先,貸方税区分,貸方インボイス,貸方金額,摘要,仕訳メモ,タグ
1,2025/6/1,人件費,,,,,,1000,普通預金,,,,,,1000,給与支払,,人件費`;
      const previewResult = await previewUsecase.execute({ csvContent, politicalOrganizationId: "1" });
      mockRepository.createMany.mockImplementation(async (transactions) =>
        transactions.map((t, index) => ({ ...t, id: `new-id-${index}`, label: t.label || '', created_at: new Date(), updated_at: new Date() })),
      );

      const result = await usecase.execute({
        validTransactions: previewResult.transactions,
        politicalOrganizationId: "1",
      });

      expect(result.errors).toEqual([]);
      expect(result.cacheWarning).toBeNull();
      expect(mockCacheInvalidator.invalidateWebappCache).toHaveBeenCalledTimes(1);
    });

    it("should reject invalid account labels and not call repository", async () => {
      // 有効と無効のアカウントラベルを含む2行のCSV
      const csvContent = `取引No,取引日,借方勘定科目,借方補助科目,借方部門,借方取引先,借方税区分,借方インボイス,借方金額,貸方勘定科目,貸方補助科目,貸方部門,貸方取引先,貸方税区分,貸方インボイス,貸方金額,摘要,仕訳メモ,タグ
1,2025/6/1,人件費,,,,,,1000,普通預金,,,,,,1000,給与支払,,人件費
2,2025/6/2,無効な科目,,,,,,2000,普通預金,,,,,,2000,無効な取引,,その他`;

      // PreviewUsecaseでvalidTransactionsを取得（エラーを含む）
      const previewInput: PreviewMfCsvInput = {
        csvContent,
        politicalOrganizationId: "test-org-id",
      };
      const previewResult = await previewUsecase.execute(previewInput);

      const input: SavePreviewTransactionsInput = {
        validTransactions: previewResult.transactions,
        politicalOrganizationId: "test-org-id",
      };

      // createManyのモック設定を追加
      mockRepository.createMany.mockResolvedValue(
        previewResult.transactions
          .filter(t => t.status === 'insert')
          .map(t => ({
            id: 'test-id',
            political_organization_id: t.political_organization_id,
            transaction_no: t.transaction_no,
            transaction_date: new Date(t.transaction_date),
            financial_year: new Date(t.transaction_date).getFullYear(),
            transaction_type: t.transaction_type!,
            debit_account: t.debit_account,
            debit_sub_account: t.debit_sub_account || '',
            debit_department: '',
            debit_partner: '',
            debit_tax_category: '',
            debit_amount: t.debit_amount,
            credit_account: t.credit_account,
            credit_sub_account: t.credit_sub_account || '',
            credit_department: '',
            credit_partner: '',
            credit_tax_category: '',
            credit_amount: t.credit_amount,
            description: t.description || '',
            friendly_category: t.friendly_category,
            memo: '',
            category_key: t.category_key,
            label: '',
            hash: '',
            created_at: new Date(),
            updated_at: new Date()
          }))
      );

      const result = await usecase.execute(input);

      // 無効な取引があるため有効な取引のみ処理される
      const validTransactionCount = previewResult.transactions.filter(t => t.status === 'insert').length;
      expect(result.processedCount).toBe(previewResult.transactions.length);
      expect(result.savedCount).toBe(validTransactionCount);

      // Repositoryは有効な取引がある場合のみ呼び出される
      if (validTransactionCount > 0) {
        expect(mockRepository.createMany).toHaveBeenCalled();
      } else {
        expect(mockRepository.createMany).not.toHaveBeenCalled();
      }
    });

    it("should handle duplicate transaction_no within same political organization", async () => {
      // 同じtransaction_noを持つが内容が異なるCSVデータ（updateとinsertの組み合わせ）
      const csvContent = `取引No,取引日,借方勘定科目,借方補助科目,借方部門,借方取引先,借方税区分,借方インボイス,借方金額,貸方勘定科目,貸方補助科目,貸方部門,貸方取引先,貸方税区分,貸方インボイス,貸方金額,摘要,仕訳メモ,タグ
TXN-001,2025/6/1,人件費,,,,,,1000,普通預金,,,,,,1000,給与支払1,,人件費
TXN-001,2025/6/2,人件費,,,,,,2000,普通預金,,,,,,2000,給与支払2,,人件費`;

      // 既存データとして同じtransaction_noが存在することをモック
      mockRepository.findByTransactionNos.mockResolvedValue([{
        id: 'existing-id',
        political_organization_id: '1',
        transaction_no: 'TXN-001',
        transaction_date: new Date('2025-06-01'),
        financial_year: 2025,
        transaction_type: 'expense',
        debit_account: '人件費',
        debit_sub_account: '',
        debit_department: '',
        debit_partner: '',
        debit_tax_category: '',
        debit_amount: 1000,
        credit_account: '普通預金',
        credit_sub_account: '',
        credit_department: '',
        credit_partner: '',
        credit_tax_category: '',
        credit_amount: 1000,
        description: '給与支払1',
        friendly_category: '',
        memo: '',
        category_key: '人件費',
        label: '',
        hash: 'different-hash', // 異なるハッシュを設定してupdateになるようにする
        created_at: new Date(),
        updated_at: new Date()
      }]);

      // Mock repository methods
      mockRepository.createMany.mockImplementation(
        async (transactions) => {
          return transactions.map((t, index) => ({
            ...t,
            id: `new-id-${index}`,
            label: t.label || '',
            hash: t.hash,
            created_at: new Date(),
            updated_at: new Date()
          }));
        }
      );

      mockRepository.updateMany.mockImplementation(
        async (updateData) => {
          return updateData.map((_, index) => ({
            id: `updated-id-${index}`,
            political_organization_id: '1',
            transaction_no: 'TXN-001',
            transaction_date: new Date(),
            financial_year: 2025,
            transaction_type: 'expense' as const,
            debit_account: '人件費',
            debit_sub_account: '',
            debit_amount: 1000,
            credit_account: '普通預金',
            credit_sub_account: '',
            credit_amount: 1000,
            description: 'updated',
            friendly_category: '',
            memo: '',
            category_key: '人件費',
            label: '',
            hash: 'updated-hash',
            created_at: new Date(),
            updated_at: new Date()
          }));
        }
      );

      const previewInput: PreviewMfCsvInput = {
        csvContent,
        politicalOrganizationId: "1",
      };
      const previewResult = await previewUsecase.execute(previewInput);

      const input: SavePreviewTransactionsInput = {
        validTransactions: previewResult.transactions,
        politicalOrganizationId: "1",
      };

      const result = await usecase.execute(input);


      // 両方ともupdateステータス（同じtransaction_noに対して複数のupdateが発生）
      expect(result.processedCount).toBe(2);
      expect(result.savedCount).toBe(2);
      expect(result.skippedCount).toBe(0);

      // 両方ともupdateなので、updateManyのみが呼ばれる
      expect(mockRepository.updateMany).toHaveBeenCalled();
      expect(mockRepository.createMany).not.toHaveBeenCalled();
      
      // findByTransactionNosが正しい引数で呼ばれることを確認
      expect(mockRepository.findByTransactionNos).toHaveBeenCalledWith(
        ["TXN-001", "TXN-001"],
        ["1"]
      );
    });

    it("should allow same transaction_no for different political organizations", async () => {
      const csvContent = `取引No,取引日,借方勘定科目,借方補助科目,借方部門,借方取引先,借方税区分,借方インボイス,借方金額,貸方勘定科目,貸方補助科目,貸方部門,貸方取引先,貸方税区分,貸方インボイス,貸方金額,摘要,仕訳メモ,タグ
TXN-001,2025/6/1,人件費,,,,,,1000,普通預金,,,,,,1000,給与支払,,人件費`;

      // 異なる政治団体では重複なし
      mockRepository.findByTransactionNos.mockResolvedValue([]);
      
      // createManyのモック設定
      mockRepository.createMany.mockResolvedValue([
        {
          id: 'test-id',
          political_organization_id: "different-org-id",
          transaction_no: "TXN-001",
          transaction_date: new Date('2025-06-01'),
          financial_year: 2025,
          transaction_type: 'expense',
          debit_account: '人件費',
          debit_sub_account: '',
          debit_department: '',
          debit_partner: '',
          debit_tax_category: '',
          debit_amount: 1000,
          credit_account: '普通預金',
          credit_sub_account: '',
          credit_department: '',
          credit_partner: '',
          credit_tax_category: '',
          credit_amount: 1000,
          description: '給与支払',
          friendly_category: '',
          memo: '',
          category_key: '人件費',
          label: '',
          hash: '',
          created_at: new Date(),
          updated_at: new Date()
        }
      ]);

      const previewInput: PreviewMfCsvInput = {
        csvContent,
        politicalOrganizationId: "different-org-id",
      };
      const previewResult = await previewUsecase.execute(previewInput);

      const input: SavePreviewTransactionsInput = {
        validTransactions: previewResult.transactions,
        politicalOrganizationId: "different-org-id",
      };

      const result = await usecase.execute(input);

      // 異なる政治団体では正常に保存されるはず
      expect(result.processedCount).toBe(1);
      expect(result.savedCount).toBe(1);
      expect(result.skippedCount).toBe(0);
      expect(result.errors).toEqual([]);
      
      // repositoryが呼ばれることを確認
      expect(mockRepository.createMany).toHaveBeenCalledTimes(1);
      expect(mockRepository.findByTransactionNos).toHaveBeenCalledWith(
        ["TXN-001"],
        ["different-org-id"]
      );
    });

    it("年度をまたいで同じ取引No がある CSV は、前年度の取引を更新せず年度ごとに新規・更新する", async () => {
      const csvContent = `取引No,取引日,借方勘定科目,借方補助科目,借方部門,借方取引先,借方税区分,借方インボイス,借方金額,貸方勘定科目,貸方補助科目,貸方部門,貸方取引先,貸方税区分,貸方インボイス,貸方金額,摘要,仕訳メモ,タグ
1,2025/6/1,人件費,,,,,,1000,普通預金,,,,,,1000,給与支払（2025）,,人件費
1,2026/1/5,人件費,,,,,,2000,普通預金,,,,,,2000,給与支払（2026）,,人件費`;

      // 2025 年度に取引No 1 が既にあり、内容が CSV と異なる
      mockRepository.findByTransactionNos.mockResolvedValue([{
        id: 'existing-2025-1',
        political_organization_id: '1',
        transaction_no: '1',
        transaction_date: new Date('2025-06-01'),
        financial_year: 2025,
        transaction_type: 'expense',
        debit_account: '人件費',
        debit_amount: 1000,
        credit_account: '普通預金',
        credit_amount: 1000,
        description: '給与支払（2025・修正前）',
        friendly_category: '',
        memo: '',
        category_key: '人件費',
        label: '',
        hash: 'old-hash',
        created_at: new Date(),
        updated_at: new Date()
      }]);
      mockRepository.createMany.mockImplementation(async (transactions) =>
        transactions.map((t, index) => ({ ...t, id: `new-id-${index}`, label: t.label || '', created_at: new Date(), updated_at: new Date() })),
      );
      mockRepository.updateMany.mockImplementation(async (updateData) =>
        updateData.map((d, index) => ({ ...(d.update as CreateTransactionInput), id: `updated-id-${index}`, label: '', created_at: new Date(), updated_at: new Date() })),
      );

      const previewResult = await previewUsecase.execute({ csvContent, politicalOrganizationId: "1" });
      expect(previewResult.transactions.map((t) => t.status)).toEqual(["update", "insert"]);

      const result = await usecase.execute({
        validTransactions: previewResult.transactions,
        politicalOrganizationId: "1",
      });

      expect(result.savedCount).toBe(2);
      // 2025 年度の取引No 1 だけを更新対象にする
      expect(mockRepository.updateMany).toHaveBeenCalledWith([
        expect.objectContaining({
          where: { politicalOrganizationId: BigInt(1), financialYear: 2025, transactionNo: "1" },
        }),
      ]);
      // 2026 年度の取引No 1 は新規として作る
      expect(mockRepository.createMany).toHaveBeenCalledWith([
        expect.objectContaining({ transaction_no: "1", financial_year: 2026 }),
      ]);
    });
    });

  describe("ブラウザから戻った行はサーバーで判定し直す", () => {
    const header = `取引No,取引日,借方勘定科目,借方補助科目,借方部門,借方取引先,借方税区分,借方インボイス,借方金額,貸方勘定科目,貸方補助科目,貸方部門,貸方取引先,貸方税区分,貸方インボイス,貸方金額,摘要,仕訳メモ,タグ`;

    beforeEach(() => {
      mockRepository.createMany.mockImplementation(async (transactions) =>
        transactions.map((t, index) => ({ ...t, id: `new-id-${index}`, label: t.label || '', created_at: new Date(), updated_at: new Date() })),
      );
      mockRepository.updateMany.mockImplementation(async (updateData) =>
        updateData.map((d, index) => ({ ...(d.update as CreateTransactionInput), political_organization_id: "1", id: `updated-id-${index}`, label: '', created_at: new Date(), updated_at: new Date() })),
      );
    });

    it("無効な行の状態・取引種別を書き換えて送り返しても保存しない", async () => {
      const csvContent = `${header}
1,2025/6/1,人件費,,,,,,1000,普通預金,,,,,,1000,給与支払,,人件費
2,2025/6/2,事務所費,,,,,,2000,個人からの寄附,,,,,,2000,分類できない仕訳,,その他`;
      const previewResult = await previewUsecase.execute({ csvContent, politicalOrganizationId: "1" });
      expect(previewResult.transactions.map((t) => t.status)).toEqual(["insert", "invalid"]);

      const tampered = previewResult.transactions.map((t) => ({
        ...t,
        status: "insert" as const,
        transaction_type: "expense" as const,
        errors: [],
      }));
      const result = await usecase.execute({ validTransactions: tampered, politicalOrganizationId: "1" });

      expect(result.savedCount).toBe(1);
      expect(mockRepository.createMany).toHaveBeenCalledWith([
        expect.objectContaining({ transaction_no: "1" }),
      ]);
      expect(mockRepository.updateMany).not.toHaveBeenCalled();
    });

    it("変更のない行の状態とハッシュを書き換えて送り返しても、既存の取引を更新しない", async () => {
      const csvContent = `${header}
1,2025/6/1,人件費,,,,,,1000,普通預金,,,,,,1000,給与支払,,人件費`;
      const firstPreview = await previewUsecase.execute({ csvContent, politicalOrganizationId: "1" });
      const saved = firstPreview.transactions[0];
      mockRepository.findByTransactionNos.mockResolvedValue([{
        ...PreviewTransaction.toCreateInput(saved, "1"),
        id: "existing-id",
        label: saved.label ?? "",
        created_at: new Date(),
        updated_at: new Date(),
      }]);
      const previewResult = await previewUsecase.execute({ csvContent, politicalOrganizationId: "1" });
      expect(previewResult.transactions[0].status).toBe("skip");

      const result = await usecase.execute({
        validTransactions: [{ ...previewResult.transactions[0], status: "update", hash: "tampered-hash" }],
        politicalOrganizationId: "1",
      });

      expect(result.savedCount).toBe(0);
      expect(result.skippedCount).toBe(1);
      expect(mockRepository.updateMany).not.toHaveBeenCalled();
      expect(mockRepository.createMany).not.toHaveBeenCalled();
    });

    it("既存の取引がある行を新規として送り返しても、重複して作らず既存の取引を更新する", async () => {
      const csvContent = `${header}
1,2025/6/1,人件費,,,,,,1000,普通預金,,,,,,1000,給与支払（修正後）,,人件費`;
      const previewResult = await previewUsecase.execute({ csvContent, politicalOrganizationId: "1" });
      mockRepository.findByTransactionNos.mockResolvedValue([{
        ...PreviewTransaction.toCreateInput(previewResult.transactions[0], "1"),
        description: "給与支払（修正前）",
        hash: "old-hash",
        id: "existing-id",
        label: "",
        created_at: new Date(),
        updated_at: new Date(),
      }]);

      const result = await usecase.execute({
        validTransactions: previewResult.transactions.map((t) => ({ ...t, status: "insert" as const })),
        politicalOrganizationId: "1",
      });

      expect(result.savedCount).toBe(1);
      expect(mockRepository.createMany).not.toHaveBeenCalled();
      expect(mockRepository.updateMany).toHaveBeenCalledWith([
        expect.objectContaining({
          where: { politicalOrganizationId: BigInt(1), financialYear: 2025, transactionNo: "1" },
          update: expect.objectContaining({ hash: previewResult.transactions[0].hash }),
        }),
      ]);
    });

    it("書き換えられた取引種別は使わず、科目から決まる取引種別で保存する", async () => {
      const csvContent = `${header}
1,2025/6/1,人件費,,,,,,1000,普通預金,,,,,,1000,給与支払,,人件費`;
      const previewResult = await previewUsecase.execute({ csvContent, politicalOrganizationId: "1" });

      await usecase.execute({
        validTransactions: [{ ...previewResult.transactions[0], transaction_type: "income", hash: "tampered-hash" }],
        politicalOrganizationId: "1",
      });

      expect(mockRepository.createMany).toHaveBeenCalledWith([
        expect.objectContaining({
          transaction_type: "expense",
          hash: previewResult.transactions[0].hash,
        }),
      ]);
    });
  });

  describe("タグが外された取引の削除", () => {
    const header = `取引No,取引日,借方勘定科目,借方補助科目,借方部門,借方取引先,借方税区分,借方インボイス,借方金額,貸方勘定科目,貸方補助科目,貸方部門,貸方取引先,貸方税区分,貸方インボイス,貸方金額,摘要,仕訳メモ,タグ`;
    const taggedCsv = `${header}
1,2025/6/1,人件費,,,,,,1000,普通預金,,,,,,1000,給与支払,,人件費`;
    const untaggedCsv = `${header}
1,2025/6/1,人件費,,,,,,1000,普通預金,,,,,,1000,給与支払,,`;

    const mockExistingFrom = async (csvContent: string) => {
      const preview = await previewUsecase.execute({ csvContent, politicalOrganizationId: "1" });
      const saved = preview.transactions[0];
      mockRepository.findByTransactionNos.mockResolvedValue([{
        ...PreviewTransaction.toCreateInput(saved, "1"),
        id: "existing-id",
        label: saved.label ?? "",
        created_at: new Date(),
        updated_at: new Date(),
      }]);
    };

    it("タグを外した仕訳と同じ取引が既にあれば、プレビューで削除と判定し、保存時に既存の取引を削除する", async () => {
      await mockExistingFrom(taggedCsv);
      const previewResult = await previewUsecase.execute({ csvContent: untaggedCsv, politicalOrganizationId: "1" });
      expect(previewResult.transactions[0].status).toBe("delete");
      expect(previewResult.summary.deleteCount).toBe(1);

      const result = await usecase.execute({
        validTransactions: previewResult.transactions,
        politicalOrganizationId: "1",
      });

      expect(result.deletedCount).toBe(1);
      expect(result.savedCount).toBe(0);
      expect(mockRepository.delete).toHaveBeenCalledWith("existing-id");
      expect(mockRepository.createMany).not.toHaveBeenCalled();
      expect(mockRepository.updateMany).not.toHaveBeenCalled();
      expect(mockCacheInvalidator.invalidateWebappCache).toHaveBeenCalled();
    });

    it("削除の途中で失敗しても、確定した分があればキャッシュを無効化する", async () => {
      const taggedTwoRows = `${taggedCsv}
2,2025/6/2,人件費,,,,,,1000,普通預金,,,,,,1000,給与支払,,人件費`;
      const untaggedTwoRows = `${untaggedCsv}
2,2025/6/2,人件費,,,,,,1000,普通預金,,,,,,1000,給与支払,,`;
      const saved = (await previewUsecase.execute({ csvContent: taggedTwoRows, politicalOrganizationId: "1" })).transactions;
      mockRepository.findByTransactionNos.mockResolvedValue(saved.map((t, index) => ({
        ...PreviewTransaction.toCreateInput(t, "1"),
        id: `existing-id-${index}`,
        label: t.label ?? "",
        created_at: new Date(),
        updated_at: new Date(),
      })));
      mockRepository.delete
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error("Database connection failed"));
      const previewResult = await previewUsecase.execute({ csvContent: untaggedTwoRows, politicalOrganizationId: "1" });

      const result = await usecase.execute({
        validTransactions: previewResult.transactions,
        politicalOrganizationId: "1",
      });

      expect(result.errors).toContain("データの保存中にエラーが発生しました");
      expect(result.deletedCount).toBe(1);
      expect(mockCacheInvalidator.invalidateWebappCache).toHaveBeenCalledTimes(1);
    });

    it("同じ取引No のタグ無し行が複数あっても、既存の取引は 1 回だけ削除する", async () => {
      await mockExistingFrom(taggedCsv);
      const previewResult = await previewUsecase.execute({ csvContent: `${untaggedCsv}
1,2025/6/1,人件費,,,,,,1000,普通預金,,,,,,1000,給与支払,,`, politicalOrganizationId: "1" });

      const result = await usecase.execute({
        validTransactions: previewResult.transactions,
        politicalOrganizationId: "1",
      });

      expect(result.errors).toEqual([]);
      expect(result.deletedCount).toBe(1);
      expect(mockRepository.delete).toHaveBeenCalledTimes(1);
      expect(mockRepository.delete).toHaveBeenCalledWith("existing-id");
    });

    it("タグの無い仕訳でも、同じ取引が無ければ削除せず無効のままにする", async () => {
      const previewResult = await previewUsecase.execute({ csvContent: untaggedCsv, politicalOrganizationId: "1" });
      expect(previewResult.transactions[0].status).toBe("invalid");

      const result = await usecase.execute({
        validTransactions: previewResult.transactions.map((t) => ({ ...t, status: "delete" as const, existingTransactionId: "999" })),
        politicalOrganizationId: "1",
      });

      expect(result.deletedCount).toBe(0);
      expect(mockRepository.delete).not.toHaveBeenCalled();
    });

    it("タグの付いた行を削除として送り返しても、既存の取引を削除しない", async () => {
      await mockExistingFrom(taggedCsv);
      const previewResult = await previewUsecase.execute({ csvContent: taggedCsv, politicalOrganizationId: "1" });
      expect(previewResult.transactions[0].status).toBe("skip");

      const result = await usecase.execute({
        validTransactions: previewResult.transactions.map((t) => ({ ...t, status: "delete" as const, existingTransactionId: "existing-id" })),
        politicalOrganizationId: "1",
      });

      expect(result.deletedCount).toBe(0);
      expect(mockRepository.delete).not.toHaveBeenCalled();
    });
  });
});

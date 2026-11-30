import {
  PreviewMfCsvUsecase,
  type PreviewMfCsvInput,
} from "@/server/contexts/data-import/application/usecases/preview-mf-csv-usecase";
import { readFileSync } from "fs";
import { join } from "path";
import { ImportFormatError } from "@/server/contexts/data-import/domain/errors/import-format-error";
import { MfCsvJournalSource } from "@/server/contexts/data-import/infrastructure/mf/mf-csv-journal-source";
import { bufferToString } from "@/server/contexts/shared/domain/services/encoding-converter";
import { TransactionValidator } from "@/server/contexts/data-import/domain/services/transaction-validator";
import type { ITransactionRepository } from "@/server/contexts/shared/domain/repositories/transaction-repository.interface";

describe("PreviewMfCsvUsecase", () => {
  const mockTransactionRepository: jest.Mocked<ITransactionRepository> = {
    findWithPagination: jest.fn(),
    updateMany: jest.fn(),
    delete: jest.fn(),
    deleteAll: jest.fn(),
    createMany: jest.fn(),
    findByTransactionNos: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockTransactionRepository.findByTransactionNos.mockResolvedValue([]);
  });

  it("processes CSV content and returns preview result", async () => {
    const csvContent = `取引No,取引日,借方勘定科目,借方補助科目,借方税区,借方部門,借方金額(円),借方税額,貸方勘定科目,貸方補助科目,貸方税区,貸方部門,貸方金額(円),貸方税額,摘要,起訖タグ,MF仕訳タイプ,決算整理仕訳,作成日時,作成者,最終更新日時,最終更新
1,2025/6/6,普通預金,【公人】テスト銀行,対象外,,1500000,0,寄附金,,対象外,,1500000,0,拠出 テスト太郎,テスト太郎,,,,,,`;

    const input: PreviewMfCsvInput = {
      csvContent,
      politicalOrganizationId: "org-123",
    };

    const usecase = new PreviewMfCsvUsecase(
      mockTransactionRepository,
      new MfCsvJournalSource(),
    );
    const result = await usecase.execute(input);

    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0].transaction_no).toBe("1");
    expect(result.transactions[0].political_organization_id).toBe("org-123");
    expect(result.summary).toBeDefined();
    expect(result.statistics).toBeDefined();
  });

  it("returns empty result for empty CSV", async () => {
    const input: PreviewMfCsvInput = {
      csvContent: "",
      politicalOrganizationId: "org-123",
    };

    const usecase = new PreviewMfCsvUsecase(
      mockTransactionRepository,
      new MfCsvJournalSource(),
    );
    const result = await usecase.execute(input);

    expect(result.transactions).toHaveLength(0);
    expect(result.summary.totalCount).toBe(0);
  });

  it("rejects with ImportFormatError when CSV has no recognized headers", async () => {
    const input: PreviewMfCsvInput = {
      csvContent: "名前,金額\n山田,1000",
      politicalOrganizationId: "org-123",
    };

    const usecase = new PreviewMfCsvUsecase(
      mockTransactionRepository,
      new MfCsvJournalSource(),
    );

    await expect(usecase.execute(input)).rejects.toThrow(ImportFormatError);
    await expect(usecase.execute(input)).rejects.toThrow("MFクラウド会計の仕訳帳の形式ではありません");
    expect(mockTransactionRepository.findByTransactionNos).not.toHaveBeenCalled();
  });

  it("returns empty result when CSV has valid headers but no data rows", async () => {
    const input: PreviewMfCsvInput = {
      csvContent: `取引No,取引日,借方勘定科目,借方補助科目,借方税区,借方部門,借方金額(円),借方税額,貸方勘定科目,貸方補助科目,貸方税区,貸方部門,貸方金額(円),貸方税額,摘要,起訖タグ,MF仕訳タイプ,決算整理仕訳,作成日時,作成者,最終更新日時,最終更新\n`,
      politicalOrganizationId: "org-123",
    };

    const usecase = new PreviewMfCsvUsecase(
      mockTransactionRepository,
      new MfCsvJournalSource(),
    );
    const result = await usecase.execute(input);

    expect(result.transactions).toHaveLength(0);
    expect(result.summary.totalCount).toBe(0);
  });

  it("returns empty result when an unexpected error occurs", async () => {
    mockTransactionRepository.findByTransactionNos.mockRejectedValue(new Error("db down"));
    const csvContent = `取引No,取引日,借方勘定科目,借方補助科目,借方税区,借方部門,借方金額(円),借方税額,貸方勘定科目,貸方補助科目,貸方税区,貸方部門,貸方金額(円),貸方税額,摘要,起訖タグ,MF仕訳タイプ,決算整理仕訳,作成日時,作成者,最終更新日時,最終更新
1,2025/6/6,普通預金,【公人】テスト銀行,対象外,,1500000,0,寄附金,,対象外,,1500000,0,拠出 テスト太郎,テスト太郎,,,,,,`;

    const usecase = new PreviewMfCsvUsecase(
      mockTransactionRepository,
      new MfCsvJournalSource(),
    );
    const result = await usecase.execute({ csvContent, politicalOrganizationId: "org-123" });

    expect(result.transactions).toHaveLength(0);
  });

  it("detects existing transactions as duplicates", async () => {
    // 有効な勘定科目を使用: 普通預金（BS）、個人からの寄附（PL）
    const csvContent = `取引No,取引日,借方勘定科目,借方補助科目,借方税区,借方部門,借方金額(円),借方税額,貸方勘定科目,貸方補助科目,貸方税区,貸方部門,貸方金額(円),貸方税額,摘要,起訖タグ,MF仕訳タイプ,決算整理仕訳,作成日時,作成者,最終更新日時,最終更新
1,2025/6/6,普通預金,【公人】テスト銀行,対象外,,100000,0,個人からの寄附,,対象外,,100000,0,テスト,タグ,,,,,,`;

    // Mock existing transaction with different hash (will be update)
    mockTransactionRepository.findByTransactionNos.mockResolvedValue([
      {
        id: "1",
        political_organization_id: "123",
        transaction_no: "1",
        transaction_date: new Date("2025-06-06"),
        financial_year: 2025,
        transaction_type: "income",
        debit_account: "普通預金",
        debit_sub_account: "【公人】テスト銀行",
        debit_amount: 100000,
        credit_account: "個人からの寄附",
        credit_sub_account: undefined,
        credit_amount: 100000,
        description: "テスト",
        label: "",
        memo: undefined,
        friendly_category: "タグ",
        category_key: "individual-donations",
        hash: "different-hash", // Different hash triggers 'update' status
        created_at: new Date(),
        updated_at: new Date(),
      },
    ]);

    const input: PreviewMfCsvInput = {
      csvContent,
      politicalOrganizationId: "123",
    };

    const usecase = new PreviewMfCsvUsecase(
      mockTransactionRepository,
      new MfCsvJournalSource(),
    );
    const result = await usecase.execute(input);

    expect(result.transactions).toHaveLength(1);
    // Status should be 'update' because transaction_no exists but hash differs
    expect(result.transactions[0].status).toBe("update");
  });

  it("uses custom dependencies when provided", async () => {
    const mockSource = new MfCsvJournalSource();
    const mockValidator = new TransactionValidator();

    const loadSpy = jest.spyOn(mockSource, "load");

    const csvContent = `取引No,取引日,借方勘定科目,借方補助科目,借方税区,借方部門,借方金額(円),借方税額,貸方勘定科目,貸方補助科目,貸方税区,貸方部門,貸方金額(円),貸方税額,摘要,起訖タグ,MF仕訳タイプ,決算整理仕訳,作成日時,作成者,最終更新日時,最終更新
1,2025/7/1,現金,,対象外,,50000,0,雑収入,,対象外,,50000,0,テスト収入,収入,,,,,,`;

    const input: PreviewMfCsvInput = {
      csvContent,
      politicalOrganizationId: "org-456",
    };

    const usecase = new PreviewMfCsvUsecase(
      mockTransactionRepository,
      mockSource,
      mockValidator,
    );

    await usecase.execute(input);

    expect(loadSpy).toHaveBeenCalledWith(csvContent);
  });

  /**
   * 取り込み元を MF クラウドに依存しないポートへ切り離す前（#2212）の結果を tests/data/mf-preview-expected.json に記録してある。
   * 同じ CSV をプレビューしたときに、各行の状態・取引種別・カテゴリ・ラベル・ハッシュ・却下理由が変わらないことを確かめる。
   * ハッシュは取引日を UTC の日付にして計算するため実行環境のタイムゾーンで変わる。UTC（CI）と JST の両方の値を記録してあり、
   * jest は tests/global-setup.js で TZ=UTC に固定して実行する
   */
  describe("MF クラウドの CSV のプレビュー結果が変わらない", () => {
    type ExpectedRow = {
      transaction_no: string;
      status: string;
      transaction_type: string | null;
      category_key: string;
      label: string | null;
      hash: Record<string, string>;
      errors: string[];
    };
    const dataDir = join(__dirname, "../../../../../data");
    const expected: Record<string, ExpectedRow[]> = JSON.parse(
      readFileSync(join(dataDir, "mf-preview-expected.json"), "utf-8"),
    );
    const timezoneOffset = String(new Date(2025, 3, 1).getTimezoneOffset());

    // タグを外した行（110）と内容が変わった行（111）は既存の取引として扱う
    const existingTransaction = (transactionNo: string) => ({
      id: `existing-${transactionNo}`,
      political_organization_id: "org-1",
      transaction_no: transactionNo,
      transaction_date: new Date("2025-04-01"),
      financial_year: 2025,
      transaction_type: "income" as const,
      debit_account: "普通預金",
      debit_sub_account: undefined,
      debit_amount: 1,
      credit_account: "個人からの寄附",
      credit_sub_account: undefined,
      credit_amount: 1,
      description: "",
      label: "",
      memo: undefined,
      friendly_category: "寄附",
      category_key: "individual-donations",
      hash: "h",
      created_at: new Date(),
      updated_at: new Date(),
    });

    it.each(Object.keys(expected))("%s", async (fileName) => {
      if (!(timezoneOffset in expected[fileName][0].hash)) {
        throw new Error(
          `タイムゾーンのオフセット ${timezoneOffset} 分のハッシュが記録されていません。TZ=UTC で実行してください`,
        );
      }
      mockTransactionRepository.findByTransactionNos.mockResolvedValue([
        existingTransaction("110"),
        existingTransaction("111"),
      ]);
      const csvContent = bufferToString(readFileSync(join(dataDir, fileName)));

      const usecase = new PreviewMfCsvUsecase(mockTransactionRepository, new MfCsvJournalSource());
      const result = await usecase.execute({ csvContent, politicalOrganizationId: "org-1" });

      expect(
        result.transactions.map((t) => ({
          transaction_no: t.transaction_no,
          status: t.status,
          transaction_type: t.transaction_type,
          category_key: t.category_key,
          label: t.label ?? null,
          hash: t.hash,
          errors: t.errors,
        })),
      ).toEqual(expected[fileName].map((row) => ({ ...row, hash: row.hash[timezoneOffset] })));
    });
  });
});

import { ImportedTransaction } from "@/server/contexts/data-import/domain/models/imported-transaction";

const createMockTransaction = (overrides: Partial<ImportedTransaction> = {}): ImportedTransaction => ({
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
  ...overrides,
});

describe("ImportedTransaction.generateHash", () => {
  const testCases: Array<{
    description: string;
    input: Partial<ImportedTransaction>;
    shouldBeSame?: boolean;
    compareWith?: Partial<ImportedTransaction>;
  }> = [
    {
      description: "basic transaction data",
      input: {
        transaction_no: "T001",
        transaction_date: new Date("2025-08-15"),
        debit_account: "政治活動費",
        debit_amount: 100000,
        credit_account: "現金",
        credit_amount: 100000,
      },
    },
    {
      description: "transaction with sub accounts",
      input: {
        debit_sub_account: "サブ勘定1",
        credit_sub_account: "サブ勘定2",
      },
    },
    {
      description: "transaction with description",
      input: {
        description: "テスト取引の説明",
      },
    },
  ];

  it.each(testCases)("should generate hash for $description", ({ input }) => {
    const transaction = createMockTransaction(input);
    const hash = ImportedTransaction.generateHash(transaction);

    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash.length).toBe(64);
  });

  it("should generate same hash for identical data", () => {
    const transaction1 = createMockTransaction();
    const transaction2 = createMockTransaction();

    const hash1 = ImportedTransaction.generateHash(transaction1);
    const hash2 = ImportedTransaction.generateHash(transaction2);

    expect(hash1).toBe(hash2);
  });

  const differentDataCases: Array<{
    description: string;
    input1: Partial<ImportedTransaction>;
    input2: Partial<ImportedTransaction>;
  }> = [
    {
      description: "different transaction_no",
      input1: { transaction_no: "T001" },
      input2: { transaction_no: "T002" },
    },
    {
      description: "different transaction_date",
      input1: { transaction_date: new Date("2025-08-15") },
      input2: { transaction_date: new Date("2025-08-16") },
    },
    {
      description: "different debit_amount",
      input1: { debit_amount: 100000 },
      input2: { debit_amount: 200000 },
    },
    {
      description: "different accounts",
      input1: { debit_account: "政治活動費" },
      input2: { debit_account: "組織活動費" },
    },
    {
      description: "different friendly_category",
      input1: { friendly_category: "ポスター印刷費" },
      input2: { friendly_category: "ビラ印刷費" },
    },
    {
      description: "different label",
      input1: { label: "ラベルA" },
      input2: { label: "ラベルB" },
    },
    {
      description: "different transaction_type",
      input1: { transaction_type: "expense" },
      input2: { transaction_type: "income" },
    },
    {
      description: "different category_key",
      input1: { category_key: "political-activity" },
      input2: { category_key: "organization-activity" },
    },
  ];

  it.each(differentDataCases)("should generate different hash for $description", ({ input1, input2 }) => {
    const transaction1 = createMockTransaction(input1);
    const transaction2 = createMockTransaction(input2);

    const hash1 = ImportedTransaction.generateHash(transaction1);
    const hash2 = ImportedTransaction.generateHash(transaction2);

    expect(hash1).not.toBe(hash2);
  });

  it("should ignore non-hash fields", () => {
    const base = createMockTransaction();
    const withDifferentFields = createMockTransaction({
      political_organization_id: "different-org",
      hash: "different-hash",
    });

    const hash1 = ImportedTransaction.generateHash(base);
    const hash2 = ImportedTransaction.generateHash(withDifferentFields);

    expect(hash1).toBe(hash2);
  });

  it("should handle undefined optional fields consistently", () => {
    const withUndefined = createMockTransaction({
      debit_sub_account: undefined,
      credit_sub_account: undefined,
      description: undefined,
      label: undefined,
    });
    const withEmptyString = createMockTransaction({
      debit_sub_account: "",
      credit_sub_account: "",
      description: "",
      label: "",
    });

    const hash1 = ImportedTransaction.generateHash(withUndefined);
    const hash2 = ImportedTransaction.generateHash(withEmptyString);

    expect(hash1).toBe(hash2);
  });

  const dateTestCases: Array<{
    description: string;
    date: Date | string;
    expectError?: boolean;
  }> = [
    {
      description: "Date object",
      date: new Date("2025-08-15T10:30:00Z"),
    },
    {
      description: "valid date string",
      date: "2025-08-15",
    },
    {
      description: "invalid date string",
      date: "invalid-date",
      expectError: true,
    },
    {
      description: "invalid Date object",
      date: new Date("invalid"),
      expectError: true,
    },
  ];

  it.each(dateTestCases.filter(tc => !tc.expectError))("should handle $description", ({ date }) => {
    const transaction = createMockTransaction({ transaction_date: date as Date });
    const hash = ImportedTransaction.generateHash(transaction);

    expect(hash).toMatch(/^[a-f0-9]{64}$/);
  });

  it.each(dateTestCases.filter(tc => tc.expectError))("should throw error for $description", ({ date }) => {
    const transaction = createMockTransaction({ transaction_date: date as Date });

    expect(() => ImportedTransaction.generateHash(transaction)).toThrow("Invalid");
  });

  it("should normalize dates to same hash regardless of time", () => {
    const morning = createMockTransaction({
      transaction_date: new Date("2025-08-15T08:00:00Z"),
    });
    const evening = createMockTransaction({
      transaction_date: new Date("2025-08-15T20:00:00Z"),
    });

    const hash1 = ImportedTransaction.generateHash(morning);
    const hash2 = ImportedTransaction.generateHash(evening);

    expect(hash1).toBe(hash2);
  });
});

describe("ImportedTransaction.extractFinancialYear", () => {
  it("should return correct financial year for calendar year dates", () => {
    expect(ImportedTransaction.extractFinancialYear(new Date("2025/1/1"))).toBe(2025);
    expect(ImportedTransaction.extractFinancialYear(new Date("2025/3/31"))).toBe(2025);
    expect(ImportedTransaction.extractFinancialYear(new Date("2025/6/15"))).toBe(2025);
    expect(ImportedTransaction.extractFinancialYear(new Date("2025/12/31"))).toBe(2025);
  });

  it("日本時間で年を決める（UTC では前年の大晦日でも、日本時間の元日なら新しい年度）", () => {
    expect(ImportedTransaction.extractFinancialYear(new Date("2024-12-31T15:00:00Z"))).toBe(2025);
    expect(ImportedTransaction.extractFinancialYear(new Date("2025-12-31T14:59:59Z"))).toBe(2025);
  });

  it("時刻を持たない取引日（UTC の 0 時）の年度は、UTC で読んだ年と変わらない", () => {
    const dayMs = 24 * 60 * 60 * 1000;
    const start = Date.UTC(2023, 0, 1);
    const end = Date.UTC(2027, 0, 1);
    for (let time = start; time < end; time += dayMs) {
      const date = new Date(time);
      expect(ImportedTransaction.extractFinancialYear(date)).toBe(date.getUTCFullYear());
    }
  });
});

describe("ImportedTransaction.findExisting", () => {
  const createExisting = (overrides: {
    id: string;
    political_organization_id: string;
    transaction_no: string;
    financial_year: number;
  }) => ({
    transaction_date: new Date(`${overrides.financial_year}-06-01`),
    transaction_type: "expense" as const,
    debit_account: "政治活動費",
    debit_amount: 100000,
    credit_account: "現金",
    credit_amount: 100000,
    description: "",
    friendly_category: "支出",
    memo: "",
    category_key: "political-activity",
    label: "",
    hash: "",
    created_at: new Date(),
    updated_at: new Date(),
    ...overrides,
  });

  it("団体・年度・取引No がすべて一致する既存の取引だけを同じ取引とみなす", () => {
    const tx = createMockTransaction({
      political_organization_id: "1",
      transaction_no: "T001",
      transaction_date: new Date("2025-08-15"),
    });
    const existing = [
      createExisting({ id: "other-org", political_organization_id: "2", transaction_no: "T001", financial_year: 2025 }),
      createExisting({ id: "other-year", political_organization_id: "1", transaction_no: "T001", financial_year: 2024 }),
      createExisting({ id: "other-no", political_organization_id: "1", transaction_no: "T002", financial_year: 2025 }),
      createExisting({ id: "same", political_organization_id: "1", transaction_no: "T001", financial_year: 2025 }),
    ];

    expect(ImportedTransaction.findExisting(tx, existing)?.id).toBe("same");
    expect(ImportedTransaction.findExisting(tx, existing.slice(0, 3))).toBeUndefined();
  });

  it("既存の取引を特定するキーは、団体・取引日から求めた年度・取引No", () => {
    const tx = createMockTransaction({
      political_organization_id: "1",
      transaction_no: "T001",
      transaction_date: new Date("2026-01-05"),
    });

    expect(ImportedTransaction.existingTransactionKey(tx)).toEqual({
      politicalOrganizationId: "1",
      financialYear: 2026,
      transactionNo: "T001",
    });
  });
});

describe("ImportedTransaction.generateHash の値は、保存済みの取引のハッシュと比べるので変わらない", () => {
  it("任意項目が空の取引のハッシュ値が変わらない", () => {
    const transaction = createMockTransaction({
      political_organization_id: "1",
      friendly_category: "ポスター印刷費",
    });

    expect(ImportedTransaction.generateHash(transaction)).toBe(
      "06b65a21e32887d7021477ad2f247d42cea7b7c0749b5d871ebe64a9e37f6091",
    );
  });

  it("すべての項目が埋まった取引のハッシュ値が変わらない", () => {
    const transaction = createMockTransaction({
      political_organization_id: "1",
      transaction_no: "2-15",
      transaction_date: new Date("2024-12-31T15:00:00Z"),
      transaction_type: "income",
      debit_account: "普通預金",
      debit_sub_account: "みらい銀行",
      debit_amount: 5000,
      credit_account: "個人からの寄附",
      credit_sub_account: "山田",
      credit_amount: 5000,
      description: "寄附 山田様",
      label: "寄附",
      friendly_category: "個人寄附",
      category_key: "donation-individual",
    });

    expect(ImportedTransaction.generateHash(transaction)).toBe(
      "d613c15196c9ae4a1b2e42624a3e8353fcb0db98fa9e7a26f28a303cd03a4c2e",
    );
  });
});

describe("ImportedTransaction.toCreateInput / toUpdateInput", () => {
  const transaction = createMockTransaction({
    political_organization_id: "org-1",
    transaction_no: "T010",
    transaction_date: new Date("2025-03-10"),
    debit_sub_account: "サブ勘定",
    credit_sub_account: undefined,
    description: undefined,
    label: "ラベル",
    hash: "abc",
  });

  const expectedSavedValues = {
    transaction_no: "T010",
    transaction_date: new Date("2025-03-10"),
    financial_year: 2025,
    transaction_type: "expense",
    debit_account: "政治活動費",
    debit_sub_account: "サブ勘定",
    debit_department: "",
    debit_partner: "",
    debit_tax_category: "",
    debit_amount: 100000,
    credit_account: "現金",
    credit_sub_account: "",
    credit_department: "",
    credit_partner: "",
    credit_tax_category: "",
    credit_amount: 100000,
    description: "",
    label: "ラベル",
    friendly_category: "支出",
    memo: "",
    category_key: "political-activity",
    hash: "abc",
  };

  it("新規に保存する値は、指定した団体と、取引日から求めた年度・空欄を埋めた項目を持つ", () => {
    expect(ImportedTransaction.toCreateInput(transaction, "org-2")).toEqual({
      political_organization_id: "org-2",
      ...expectedSavedValues,
    });
  });

  it("更新する値は団体を含まず、新規と同じ項目を持つ", () => {
    expect(ImportedTransaction.toUpdateInput(transaction)).toEqual(expectedSavedValues);
  });

  it("取引種別が決まっていない取引は保存用の値に変換できない", () => {
    const unclassified = createMockTransaction({ transaction_type: null });

    expect(() => ImportedTransaction.toCreateInput(unclassified, "org-1")).toThrow(
      "Invalid transaction type",
    );
    expect(() => ImportedTransaction.toUpdateInput(unclassified)).toThrow(
      "Invalid transaction type",
    );
  });
});

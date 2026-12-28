import {
  XmlExportUsecase,
  KNOWN_FORM_IDS,
} from "@/server/contexts/report/application/usecases/xml-export-usecase";
import type { DonationAssembler } from "@/server/contexts/report/application/services/donation-assembler";
import type { ExpenseAssembler } from "@/server/contexts/report/application/services/expense-assembler";
import type { IncomeAssembler } from "@/server/contexts/report/application/services/income-assembler";
import type { IOrganizationReportProfileRepository } from "@/server/contexts/report/domain/repositories/organization-report-profile-repository.interface";
import type { IncomeData } from "@/server/contexts/report/domain/models/report-data";
import type { OrganizationReportProfile } from "@/server/contexts/report/domain/models/organization-report-profile";

describe("XmlExportUsecase", () => {
  let usecase: XmlExportUsecase;
  let mockProfileRepository: jest.Mocked<IOrganizationReportProfileRepository>;
  let mockDonationAssembler: jest.Mocked<DonationAssembler>;
  let mockIncomeAssembler: jest.Mocked<IncomeAssembler>;
  let mockExpenseAssembler: jest.Mocked<ExpenseAssembler>;

  const createMockProfile = (
    overrides: Partial<OrganizationReportProfile> = {},
  ): OrganizationReportProfile => ({
    id: "1",
    politicalOrganizationId: "123",
    financialYear: 2024,
    officialName: "テスト政治団体",
    officialNameKana: "テストセイジダンタイ",
    officeAddress: "東京都千代田区",
    officeAddressBuilding: null,
    details: {},
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  });

  beforeEach(() => {
    mockProfileRepository = {
      findByOrganizationIdAndYear: jest.fn().mockResolvedValue(createMockProfile()),
      getOrganizationSlug: jest.fn().mockResolvedValue("team-mirai"),
      create: jest.fn(),
      update: jest.fn(),
    } as jest.Mocked<IOrganizationReportProfileRepository>;
    mockDonationAssembler = {
      assemble: jest.fn().mockResolvedValue({
        personalDonations: {
          totalAmount: 0,
          sonotaGk: 0,
          rows: [],
        },
      }),
    } as unknown as jest.Mocked<DonationAssembler>;
    mockIncomeAssembler = {
      assemble: jest.fn(),
    } as unknown as jest.Mocked<IncomeAssembler>;
    mockExpenseAssembler = {
      assemble: jest.fn().mockResolvedValue({
        personnelExpenses: { totalAmount: 0 },
        utilityExpenses: {
          totalAmount: 0,
          underThresholdAmount: 0,
          rows: [],
        },
        suppliesExpenses: {
          totalAmount: 0,
          underThresholdAmount: 0,
          rows: [],
        },
        officeExpenses: {
          totalAmount: 0,
          underThresholdAmount: 0,
          rows: [],
        },
        organizationExpenses: [],
        electionExpenses: [],
        publicationExpenses: [],
        advertisingExpenses: [],
        fundraisingPartyExpenses: [],
        otherBusinessExpenses: [],
        researchExpenses: [],
        donationGrantExpenses: [],
        otherPoliticalExpenses: [],
        grantExpenditures: { totalAmount: 0, rows: [] },
      }),
    } as unknown as jest.Mocked<ExpenseAssembler>;
    usecase = new XmlExportUsecase(
      mockProfileRepository,
      mockDonationAssembler,
      mockIncomeAssembler,
      mockExpenseAssembler,
    );
    jest.clearAllMocks();
  });

  describe("execute", () => {
    it("generates complete XML document with proper structure", async () => {
      const mockIncomeData: IncomeData = {
        businessIncome: {
          totalAmount: 0,
          rows: [],
        },
        loanIncome: {
          totalAmount: 0,
          rows: [],
        },
        grantIncome: {
          totalAmount: 0,
          rows: [],
        },
        otherIncome: {
          totalAmount: 250000,
          underThresholdAmount: 0,
          rows: [
            {
              ichirenNo: "1",
              tekiyou: "その他の収入",
              kingaku: 150000,
              bikou: "MF行番号: 1",
            },
            {
              ichirenNo: "2",
              tekiyou: "その他の収入",
              kingaku: 100000,
              bikou: "MF行番号: 2",
            },
          ],
        },
      };
      mockIncomeAssembler.assemble.mockResolvedValue(mockIncomeData);

      const result = await usecase.execute({
        politicalOrganizationId: "123",
        financialYear: 2024,
      });

      expect(result.xml).toContain('<?xml version="1.0" encoding="Shift_JIS"');
      expect(result.xml).toContain("<BOOK>");
      expect(result.xml).toContain("<HEAD>");
      expect(result.xml).toContain("<VERSION>20081001</VERSION>");
      expect(result.xml).toContain("<SYUUSHI07_06>");
      expect(result.xml).toContain("<KINGAKU_GK>250000</KINGAKU_GK>");
      expect(result.xml).toContain("</BOOK>");

      expect(result.filename).toMatch(/^report_2024_team-mirai_\d{8}_\d{4}\.xml$/);
      expect(result.shiftJisBuffer).toBeInstanceOf(Buffer);
      expect(result.reportData.income.otherIncome.totalAmount).toBe(250000);
    });

    it("flags the always-output SYUUSHI07_01 and SYUUSHI07_02 plus SYUUSHI07_06 when only other income has data", async () => {
      const mockIncomeData: IncomeData = {
        businessIncome: {
          totalAmount: 0,
          rows: [],
        },
        loanIncome: {
          totalAmount: 0,
          rows: [],
        },
        grantIncome: {
          totalAmount: 0,
          rows: [],
        },
        otherIncome: {
          totalAmount: 100000,
          underThresholdAmount: 0,
          rows: [
            {
              ichirenNo: "1",
              tekiyou: "テスト",
              kingaku: 100000,
              bikou: "MF行番号: 1",
            },
          ],
        },
      };
      mockIncomeAssembler.assemble.mockResolvedValue(mockIncomeData);

      const result = await usecase.execute({
        politicalOrganizationId: "123",
        financialYear: 2024,
      });

      expect(result.xml).toContain("<SYUUSHI_UMU_FLG>");
      expect(result.xml).toContain("<SYUUSHI_UMU>");

      const expectedFlagStart = "110001";
      expect(result.xml).toContain(expectedFlagStart);
    });

    it.each([
      { businessIncome: 0, exceeds: false },
      { businessIncome: 1, exceeds: true },
    ])(
      "前年繰越額が上限のとき、本年収入 $businessIncome 円なら桁数超過エラー: $exceeds",
      async ({ businessIncome, exceeds }) => {
        mockProfileRepository.findByOrganizationIdAndYear.mockResolvedValue(
          createMockProfile({ details: { previousYearCarryover: 999_999_999_999 } }),
        );
        mockIncomeAssembler.assemble.mockResolvedValue({
          businessIncome: { totalAmount: businessIncome, rows: [] },
          loanIncome: { totalAmount: 0, rows: [] },
          grantIncome: { totalAmount: 0, rows: [] },
          otherIncome: { totalAmount: 0, underThresholdAmount: 0, rows: [] },
        });

        const execution = usecase.execute({ politicalOrganizationId: "123", financialYear: 2024 });

        if (exceeds) {
          await expect(execution).rejects.toThrow("収入総額が様式の上限（12桁）を超えています");
        } else {
          expect((await execution).xml).toContain("<SYUNYU_SGK>999999999999</SYUNYU_SGK>");
        }
      },
    );

    it("properly escapes special XML characters", async () => {
      const mockIncomeData: IncomeData = {
        businessIncome: {
          totalAmount: 0,
          rows: [],
        },
        loanIncome: {
          totalAmount: 0,
          rows: [],
        },
        grantIncome: {
          totalAmount: 0,
          rows: [],
        },
        otherIncome: {
          totalAmount: 200000,
          underThresholdAmount: 0,
          rows: [
            {
              ichirenNo: "1",
              tekiyou: "テスト & サンプル <特殊文字>",
              kingaku: 200000,
              bikou: '"引用符" & \'アポストロフィ\'',
            },
          ],
        },
      };
      mockIncomeAssembler.assemble.mockResolvedValue(mockIncomeData);

      const result = await usecase.execute({
        politicalOrganizationId: "456",
        financialYear: 2024,
      });

      expect(result.xml).toContain("&amp;");
      expect(result.xml).toContain("&lt;");
      expect(result.xml).toContain("&gt;");
    });

    it("generates correct Shift-JIS encoded bytes", async () => {
      const mockIncomeData: IncomeData = {
        businessIncome: {
          totalAmount: 0,
          rows: [],
        },
        loanIncome: {
          totalAmount: 0,
          rows: [],
        },
        grantIncome: {
          totalAmount: 0,
          rows: [],
        },
        otherIncome: {
          totalAmount: 100000,
          underThresholdAmount: 0,
          rows: [
            {
              ichirenNo: "1",
              tekiyou: "日本語テスト",
              kingaku: 100000,
              bikou: "備考欄",
            },
          ],
        },
      };
      mockIncomeAssembler.assemble.mockResolvedValue(mockIncomeData);

      const result = await usecase.execute({
        politicalOrganizationId: "789",
        financialYear: 2024,
      });

      expect(result.shiftJisBuffer.length).toBeGreaterThan(0);

      const utf8Bytes = new TextEncoder().encode(result.xml);
      expect(result.shiftJisBuffer.length).not.toBe(utf8Bytes.length);
    });

  });
});

describe("SYUUSHI_FLG constants", () => {
  it("has 23 known form IDs", () => {
    expect(KNOWN_FORM_IDS).toHaveLength(23);
  });

  it("SYUUSHI07_06 is at index 5 in known form IDs", () => {
    expect(KNOWN_FORM_IDS.indexOf("SYUUSHI07_06")).toBe(5);
  });
});

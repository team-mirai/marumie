import {
  type PersonalDonationSection,
  PersonalDonationSection as PersonalDonationSectionModel,
} from "@/server/contexts/report/domain/models/donation-transaction";
import type {
  ValidationError,
  ValidationResult,
} from "@/server/contexts/report/domain/types/validation";
import type {
  AdvertisingExpenseSection,
  DonationGrantExpenseSection,
  ElectionExpenseSection,
  FundraisingPartyExpenseSection,
  OfficeExpenseSection,
  OrganizationExpenseSection,
  OtherBusinessExpenseSection,
  OtherPoliticalExpenseSection,
  PersonnelExpenseSection,
  PublicationExpenseSection,
  ResearchExpenseSection,
  SuppliesExpenseSection,
  UtilityExpenseSection,
} from "@/server/contexts/report/domain/models/expense-transaction";
import {
  type GrantExpenditureSection,
  GrantExpenditureSection as GrantExpenditureSectionModel,
} from "@/server/contexts/report/domain/models/grant-expenditure";
import {
  AdvertisingExpenseSection as AdvertisingExpenseSectionModel,
  DonationGrantExpenseSection as DonationGrantExpenseSectionModel,
  ElectionExpenseSection as ElectionExpenseSectionModel,
  FundraisingPartyExpenseSection as FundraisingPartyExpenseSectionModel,
  OfficeExpenseSection as OfficeExpenseSectionModel,
  OrganizationExpenseSection as OrganizationExpenseSectionModel,
  OtherBusinessExpenseSection as OtherBusinessExpenseSectionModel,
  OtherPoliticalExpenseSection as OtherPoliticalExpenseSectionModel,
  PublicationExpenseSection as PublicationExpenseSectionModel,
  ResearchExpenseSection as ResearchExpenseSectionModel,
  SuppliesExpenseSection as SuppliesExpenseSectionModel,
  UtilityExpenseSection as UtilityExpenseSectionModel,
} from "@/server/contexts/report/domain/models/expense-transaction";
import {
  type BusinessIncomeSection,
  BusinessIncomeSection as BusinessIncomeSectionModel,
  type GrantIncomeSection,
  GrantIncomeSection as GrantIncomeSectionModel,
  type LoanIncomeSection,
  LoanIncomeSection as LoanIncomeSectionModel,
  type OtherIncomeSection,
  OtherIncomeSection as OtherIncomeSectionModel,
} from "@/server/contexts/report/domain/models/income-transaction";
import {
  type OrganizationReportProfile,
  OrganizationReportProfile as OrganizationReportProfileModel,
} from "@/server/contexts/report/domain/models/organization-report-profile";
import type { SummaryData } from "@/server/contexts/report/domain/models/summary-data";

export interface DonationData {
  personalDonations: PersonalDonationSection;
}

export const DonationData = {
  validate: (data: DonationData): ValidationError[] => {
    const errors: ValidationError[] = [];
    errors.push(...PersonalDonationSectionModel.validate(data.personalDonations));
    return errors;
  },
};

export interface IncomeData {
  businessIncome: BusinessIncomeSection;
  loanIncome: LoanIncomeSection;
  grantIncome: GrantIncomeSection;
  otherIncome: OtherIncomeSection;
}

export const IncomeData = {
  validate: (data: IncomeData): ValidationError[] => {
    const errors: ValidationError[] = [];
    errors.push(...BusinessIncomeSectionModel.validate(data.businessIncome));
    errors.push(...LoanIncomeSectionModel.validate(data.loanIncome));
    errors.push(...GrantIncomeSectionModel.validate(data.grantIncome));
    errors.push(...OtherIncomeSectionModel.validate(data.otherIncome));
    return errors;
  },
};

export interface ExpenseData {
  personnelExpenses: PersonnelExpenseSection;

  utilityExpenses: UtilityExpenseSection;
  suppliesExpenses: SuppliesExpenseSection;
  officeExpenses: OfficeExpenseSection;

  organizationExpenses: OrganizationExpenseSection[];
  electionExpenses: ElectionExpenseSection[];
  publicationExpenses: PublicationExpenseSection[];
  advertisingExpenses: AdvertisingExpenseSection[];
  fundraisingPartyExpenses: FundraisingPartyExpenseSection[];
  otherBusinessExpenses: OtherBusinessExpenseSection[];
  researchExpenses: ResearchExpenseSection[];
  donationGrantExpenses: DonationGrantExpenseSection[];
  otherPoliticalExpenses: OtherPoliticalExpenseSection[];

  grantExpenditures: GrantExpenditureSection;
}

export const ExpenseData = {
  shouldOutputRegularExpenseSheet(data: ExpenseData): boolean {
    return (
      UtilityExpenseSectionModel.shouldOutputSheet(data.utilityExpenses) ||
      SuppliesExpenseSectionModel.shouldOutputSheet(data.suppliesExpenses) ||
      OfficeExpenseSectionModel.shouldOutputSheet(data.officeExpenses)
    );
  },

  shouldOutputPoliticalActivitySheet(data: ExpenseData): boolean {
    return (
      data.organizationExpenses.some((s) => OrganizationExpenseSectionModel.shouldOutputSheet(s)) ||
      data.electionExpenses.some((s) => ElectionExpenseSectionModel.shouldOutputSheet(s)) ||
      data.publicationExpenses.some((s) => PublicationExpenseSectionModel.shouldOutputSheet(s)) ||
      data.advertisingExpenses.some((s) => AdvertisingExpenseSectionModel.shouldOutputSheet(s)) ||
      data.fundraisingPartyExpenses.some((s) =>
        FundraisingPartyExpenseSectionModel.shouldOutputSheet(s),
      ) ||
      data.otherBusinessExpenses.some((s) =>
        OtherBusinessExpenseSectionModel.shouldOutputSheet(s),
      ) ||
      data.researchExpenses.some((s) => ResearchExpenseSectionModel.shouldOutputSheet(s)) ||
      data.donationGrantExpenses.some((s) =>
        DonationGrantExpenseSectionModel.shouldOutputSheet(s),
      ) ||
      data.otherPoliticalExpenses.some((s) =>
        OtherPoliticalExpenseSectionModel.shouldOutputSheet(s),
      )
    );
  },

  validate: (data: ExpenseData): ValidationError[] => {
    const errors: ValidationError[] = [];
    errors.push(...UtilityExpenseSectionModel.validate(data.utilityExpenses));
    errors.push(...SuppliesExpenseSectionModel.validate(data.suppliesExpenses));
    errors.push(...OfficeExpenseSectionModel.validate(data.officeExpenses));
    for (const section of data.organizationExpenses) {
      errors.push(...OrganizationExpenseSectionModel.validate(section));
    }
    for (const section of data.electionExpenses) {
      errors.push(...ElectionExpenseSectionModel.validate(section));
    }
    for (const section of data.publicationExpenses) {
      errors.push(...PublicationExpenseSectionModel.validate(section));
    }
    for (const section of data.advertisingExpenses) {
      errors.push(...AdvertisingExpenseSectionModel.validate(section));
    }
    for (const section of data.fundraisingPartyExpenses) {
      errors.push(...FundraisingPartyExpenseSectionModel.validate(section));
    }
    for (const section of data.otherBusinessExpenses) {
      errors.push(...OtherBusinessExpenseSectionModel.validate(section));
    }
    for (const section of data.researchExpenses) {
      errors.push(...ResearchExpenseSectionModel.validate(section));
    }
    for (const section of data.donationGrantExpenses) {
      errors.push(...DonationGrantExpenseSectionModel.validate(section));
    }
    for (const section of data.otherPoliticalExpenses) {
      errors.push(...OtherPoliticalExpenseSectionModel.validate(section));
    }
    errors.push(...GrantExpenditureSectionModel.validate(data.grantExpenditures));
    return errors;
  },
};

export interface ReportData {
  profile: OrganizationReportProfile;
  donations: DonationData;
  income: IncomeData;
  expenses: ExpenseData;
}

const UNSUPPORTED_FORM_HAS_DATA = false;

export const ReportData = {
  buildSyuushiUmuFlg(data: ReportData): string {
    // why: 桁の並びは様式で決まっている（docs/reference/report-format.md の「SYUUSHI_UMU_FLG 各桁の意味」）
    const flags: Array<{ form: string; hasData: boolean }> = [
      { form: "その1", hasData: true },
      { form: "その2", hasData: true },
      {
        form: "その3",
        hasData: BusinessIncomeSectionModel.shouldOutputSheet(data.income.businessIncome),
      },
      { form: "その4", hasData: LoanIncomeSectionModel.shouldOutputSheet(data.income.loanIncome) },
      {
        form: "その5",
        hasData: GrantIncomeSectionModel.shouldOutputSheet(data.income.grantIncome),
      },
      {
        form: "その6",
        hasData: OtherIncomeSectionModel.shouldOutputSheet(data.income.otherIncome),
      },
      {
        form: "その7 1. 個人",
        hasData: PersonalDonationSectionModel.shouldOutputSheet(data.donations.personalDonations),
      },
      { form: "その7 2. 法人", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その7 3. 政治団体", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その8 1. 個人", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その8 2. 法人", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その8 3. 政治団体", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その9", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その10", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その11 1. 個人", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その11 2. 法人", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その11 3. 政治団体", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その12 1. 個人", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その12 2. 法人", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その12 3. 政治団体", hasData: UNSUPPORTED_FORM_HAS_DATA },
      {
        form: "その13",
        hasData:
          data.expenses.personnelExpenses.totalAmount > 0 ||
          ExpenseData.shouldOutputRegularExpenseSheet(data.expenses) ||
          ExpenseData.shouldOutputPoliticalActivitySheet(data.expenses),
      },
      {
        form: "その14 2. 光熱水費",
        hasData: UtilityExpenseSectionModel.shouldOutputSheet(data.expenses.utilityExpenses),
      },
      {
        form: "その14 3. 備品・消耗品費",
        hasData: SuppliesExpenseSectionModel.shouldOutputSheet(data.expenses.suppliesExpenses),
      },
      {
        form: "その14 4. 事務所費",
        hasData: OfficeExpenseSectionModel.shouldOutputSheet(data.expenses.officeExpenses),
      },
      {
        form: "その15 1. 組織活動費",
        hasData: data.expenses.organizationExpenses.some((s) =>
          OrganizationExpenseSectionModel.shouldOutputSheet(s),
        ),
      },
      {
        form: "その15 2. 選挙関係費",
        hasData: data.expenses.electionExpenses.some((s) =>
          ElectionExpenseSectionModel.shouldOutputSheet(s),
        ),
      },
      {
        form: "その15 3. 機関紙誌の発行事業費",
        hasData: data.expenses.publicationExpenses.some((s) =>
          PublicationExpenseSectionModel.shouldOutputSheet(s),
        ),
      },
      {
        form: "その15 4. 宣伝事業費",
        hasData: data.expenses.advertisingExpenses.some((s) =>
          AdvertisingExpenseSectionModel.shouldOutputSheet(s),
        ),
      },
      {
        form: "その15 5. 政治資金パーティー開催事業費",
        hasData: data.expenses.fundraisingPartyExpenses.some((s) =>
          FundraisingPartyExpenseSectionModel.shouldOutputSheet(s),
        ),
      },
      {
        form: "その15 6. その他の事業費",
        hasData: data.expenses.otherBusinessExpenses.some((s) =>
          OtherBusinessExpenseSectionModel.shouldOutputSheet(s),
        ),
      },
      {
        form: "その15 7. 調査研究費",
        hasData: data.expenses.researchExpenses.some((s) =>
          ResearchExpenseSectionModel.shouldOutputSheet(s),
        ),
      },
      {
        form: "その15 8. 寄附・交付金",
        hasData: data.expenses.donationGrantExpenses.some((s) =>
          DonationGrantExpenseSectionModel.shouldOutputSheet(s),
        ),
      },
      {
        form: "その15 9. その他の経費",
        hasData: data.expenses.otherPoliticalExpenses.some((s) =>
          OtherPoliticalExpenseSectionModel.shouldOutputSheet(s),
        ),
      },
      {
        form: "その16",
        hasData: GrantExpenditureSectionModel.shouldOutputSheet(data.expenses.grantExpenditures),
      },
      { form: "その17", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その18 01. 土地", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その18 02. 建物", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その18 03. 借地権", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その18 04. 動産", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その18 05. 預金", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その18 06. 金銭信託", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その18 07. 有価証券", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その18 08. 出資による権利", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その18 09. 貸付金", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その18 10. 敷金", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その18 11. 施設利用権", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その18 12. 借入金", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その19", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "その20 宣誓書", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "第15号 領収書等を徴し難かった支出の明細書", hasData: UNSUPPORTED_FORM_HAS_DATA },
      { form: "予備", hasData: false },
    ];

    return flags.map(({ hasData }) => (hasData ? "1" : "0")).join("");
  },

  getSummary(data: ReportData, previousYearCarryover: number = 0): SummaryData {
    const kojinKifuGk = Math.round(data.donations.personalDonations.totalAmount);

    const hojinKifuGk: number | null = null;
    const seijiKifuGk: number | null = null;

    const tokuteiKifuGk: number | null = null;

    const kifuSkeiGk = kojinKifuGk + (tokuteiKifuGk ?? 0) + (hojinKifuGk ?? 0) + (seijiKifuGk ?? 0);

    const atusenGk: number | null = null;
    const tokumeiKifuGk: number | null = null;

    const kifuGkeiGk = kifuSkeiGk + (atusenGk ?? 0) + (tokumeiKifuGk ?? 0);

    const businessIncomeAmount = Math.round(data.income.businessIncome.totalAmount);
    const loanIncomeAmount = Math.round(data.income.loanIncome.totalAmount);
    const grantIncomeAmount = Math.round(data.income.grantIncome.totalAmount);
    const otherIncomeAmount = Math.round(data.income.otherIncome.totalAmount);

    const honnenSyunyuGk =
      kifuGkeiGk + businessIncomeAmount + loanIncomeAmount + grantIncomeAmount + otherIncomeAmount;

    const zennenKksGk = Math.round(previousYearCarryover);

    const syunyuSgk = zennenKksGk + honnenSyunyuGk;

    const regularExpenseAmount =
      Math.round(data.expenses.personnelExpenses.totalAmount) +
      Math.round(data.expenses.utilityExpenses.totalAmount) +
      Math.round(data.expenses.suppliesExpenses.totalAmount) +
      Math.round(data.expenses.officeExpenses.totalAmount);

    const politicalActivityExpenseAmount =
      data.expenses.organizationExpenses.reduce((sum, s) => sum + Math.round(s.totalAmount), 0) +
      data.expenses.electionExpenses.reduce((sum, s) => sum + Math.round(s.totalAmount), 0) +
      data.expenses.publicationExpenses.reduce((sum, s) => sum + Math.round(s.totalAmount), 0) +
      data.expenses.advertisingExpenses.reduce((sum, s) => sum + Math.round(s.totalAmount), 0) +
      data.expenses.fundraisingPartyExpenses.reduce(
        (sum, s) => sum + Math.round(s.totalAmount),
        0,
      ) +
      data.expenses.otherBusinessExpenses.reduce((sum, s) => sum + Math.round(s.totalAmount), 0) +
      data.expenses.researchExpenses.reduce((sum, s) => sum + Math.round(s.totalAmount), 0) +
      data.expenses.donationGrantExpenses.reduce((sum, s) => sum + Math.round(s.totalAmount), 0) +
      data.expenses.otherPoliticalExpenses.reduce((sum, s) => sum + Math.round(s.totalAmount), 0);

    const sisyutuSgk = regularExpenseAmount + politicalActivityExpenseAmount;

    const yokunenKksGk = syunyuSgk - sisyutuSgk;

    return {
      syunyuSgk,
      zennenKksGk,
      honnenSyunyuGk,
      sisyutuSgk,
      yokunenKksGk,
      kojinFutanKgk: null,
      kojinFutanSu: null,
      kojinKifuGk,
      kojinKifuBikou: null,
      tokuteiKifuGk,
      tokuteiKifuBikou: null,
      hojinKifuGk,
      hojinKifuBikou: null,
      seijiKifuGk,
      seijiKifuBikou: null,
      kifuSkeiGk,
      kifuSkeiBikou: null,
      atusenGk,
      atusenBikou: null,
      tokumeiKifuGk,
      tokumeiBikou: null,
      kifuGkeiGk,
      kifuGkeiBikou: null,
    };
  },

  validate(data: ReportData): ValidationResult {
    const allErrors: ValidationError[] = [];

    allErrors.push(...OrganizationReportProfileModel.validate(data.profile));
    allErrors.push(...DonationData.validate(data.donations));
    allErrors.push(...IncomeData.validate(data.income));
    allErrors.push(...ExpenseData.validate(data.expenses));

    const errors = allErrors.filter((e) => e.severity === "error");
    const warnings = allErrors.filter((e) => e.severity === "warning");

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  },
};

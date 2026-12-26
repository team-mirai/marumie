import "server-only";

import { create } from "xmlbuilder2";
import type { XMLBuilder } from "xmlbuilder2/lib/interfaces";
import { PersonalDonationSection } from "@/server/contexts/report/domain/models/donation-transaction";
import {
  BusinessIncomeSection,
  GrantIncomeSection,
  LoanIncomeSection,
  OtherIncomeSection,
} from "@/server/contexts/report/domain/models/income-transaction";
import { ExpenseData, ReportData } from "@/server/contexts/report/domain/models/report-data";
import { serializePersonalDonationSection } from "@/server/contexts/report/domain/services/donation-serializer";
import {
  serializeExpenseSection,
  serializePoliticalActivityExpenseSection,
} from "@/server/contexts/report/domain/services/expense-serializer";
import { serializeExpenseSummary } from "@/server/contexts/report/domain/services/expense-summary-serializer";
import { GrantExpenditureSection } from "@/server/contexts/report/domain/models/grant-expenditure";
import { serializeGrantExpenditure } from "@/server/contexts/report/domain/services/grant-expenditure-serializer";
import { ExpenseSummaryData } from "@/server/contexts/report/domain/models/expense-summary";
import {
  serializeBusinessIncomeSection,
  serializeGrantIncomeSection,
  serializeLoanIncomeSection,
  serializeOtherIncomeSection,
} from "@/server/contexts/report/domain/services/income-serializer";
import { serializeProfileSection } from "@/server/contexts/report/domain/services/profile-serializer";
import { serializeSummarySection } from "@/server/contexts/report/domain/services/summary-serializer";

const XML_HEAD = {
  VERSION: "20081001",
  APP: "収支報告書作成ソフト (収支報告書作成ソフト)",
  FILE_FORMAT_NO: "1",
  KOKUJI_APP_FLG: "0",
  CHOUBO_APP_VER: "20081001",
} as const;

// why: 第14号様式（その N）のタグ名は SYUUSHI07_NN と決まっている（一覧は docs/reference/report-format.md）
const KNOWN_FORM_IDS = [
  "SYUUSHI07_01",
  "SYUUSHI07_02",
  "SYUUSHI07_03",
  "SYUUSHI07_04",
  "SYUUSHI07_05",
  "SYUUSHI07_06",
  "SYUUSHI07_07",
  "SYUUSHI07_08",
  "SYUUSHI07_09",
  "SYUUSHI07_10",
  "SYUUSHI07_11",
  "SYUUSHI07_12",
  "SYUUSHI07_13",
  "SYUUSHI07_14",
  "SYUUSHI07_15",
  "SYUUSHI07_16",
  "SYUUSHI07_17",
  "SYUUSHI07_18",
  "SYUUSHI07_19",
  "SYUUSHI07_20",
  "SYUUSHI08",
  "SYUUSHI08_02",
  "SYUUSHI_KIFUKOUJYO",
] as const;

const UNSUPPORTED_PREVIOUS_YEAR_CARRYOVER = 0;

type XmlSectionType = (typeof KNOWN_FORM_IDS)[number];

type XmlSection = {
  formId: XmlSectionType;
  xml: XMLBuilder;
};

export function serializeReportData(reportData: ReportData): string {
  const sections: XmlSection[] = [];

  sections.push({
    formId: "SYUUSHI07_01",
    xml: serializeProfileSection(reportData.profile),
  });

  const summaryData = ReportData.getSummary(reportData, UNSUPPORTED_PREVIOUS_YEAR_CARRYOVER);
  sections.push({
    formId: "SYUUSHI07_02",
    xml: serializeSummarySection(summaryData),
  });

  if (PersonalDonationSection.shouldOutputSheet(reportData.donations.personalDonations)) {
    sections.push({
      formId: "SYUUSHI07_07",
      xml: serializePersonalDonationSection(reportData.donations.personalDonations),
    });
  }

  if (BusinessIncomeSection.shouldOutputSheet(reportData.income.businessIncome)) {
    sections.push({
      formId: "SYUUSHI07_03",
      xml: serializeBusinessIncomeSection(reportData.income.businessIncome),
    });
  }

  if (LoanIncomeSection.shouldOutputSheet(reportData.income.loanIncome)) {
    sections.push({
      formId: "SYUUSHI07_04",
      xml: serializeLoanIncomeSection(reportData.income.loanIncome),
    });
  }

  if (GrantIncomeSection.shouldOutputSheet(reportData.income.grantIncome)) {
    sections.push({
      formId: "SYUUSHI07_05",
      xml: serializeGrantIncomeSection(reportData.income.grantIncome),
    });
  }

  if (OtherIncomeSection.shouldOutputSheet(reportData.income.otherIncome)) {
    sections.push({
      formId: "SYUUSHI07_06",
      xml: serializeOtherIncomeSection(reportData.income.otherIncome),
    });
  }

  if (ExpenseData.shouldOutputRegularExpenseSheet(reportData.expenses)) {
    sections.push({
      formId: "SYUUSHI07_14",
      xml: serializeExpenseSection(
        reportData.expenses.utilityExpenses,
        reportData.expenses.suppliesExpenses,
        reportData.expenses.officeExpenses,
      ),
    });
  }

  const expenseSummary = ExpenseSummaryData.fromExpenseData(reportData.expenses);
  if (ExpenseSummaryData.shouldOutputSheet(expenseSummary)) {
    sections.push({
      formId: "SYUUSHI07_13",
      xml: serializeExpenseSummary(expenseSummary),
    });
  }

  if (ExpenseData.shouldOutputPoliticalActivitySheet(reportData.expenses)) {
    sections.push({
      formId: "SYUUSHI07_15",
      xml: serializePoliticalActivityExpenseSection({
        organizationExpenses: reportData.expenses.organizationExpenses,
        electionExpenses: reportData.expenses.electionExpenses,
        publicationExpenses: reportData.expenses.publicationExpenses,
        advertisingExpenses: reportData.expenses.advertisingExpenses,
        fundraisingPartyExpenses: reportData.expenses.fundraisingPartyExpenses,
        otherBusinessExpenses: reportData.expenses.otherBusinessExpenses,
        researchExpenses: reportData.expenses.researchExpenses,
        donationGrantExpenses: reportData.expenses.donationGrantExpenses,
        otherPoliticalExpenses: reportData.expenses.otherPoliticalExpenses,
      }),
    });
  }

  if (GrantExpenditureSection.shouldOutputSheet(reportData.expenses.grantExpenditures)) {
    sections.push({
      formId: "SYUUSHI07_16",
      xml: serializeGrantExpenditure(reportData.expenses.grantExpenditures),
    });
  }

  return buildXmlDocument(reportData, sections);
}

function buildHeadSection(): XMLBuilder {
  const head = create().ele("HEAD");
  Object.entries(XML_HEAD).forEach(([key, value]) => {
    head.ele(key).txt(value);
  });

  return head;
}

function buildXmlDocument(reportData: ReportData, sections: XmlSection[]): string {
  const doc = create({ version: "1.0", encoding: "Shift_JIS" }).ele("BOOK");

  const headSection = buildHeadSection();
  doc.import(headSection);

  const syuushiFlgSection = buildSyuushiFlgSection(reportData);
  doc.import(syuushiFlgSection);

  for (const section of sections) {
    doc.import(section.xml);
  }

  return doc.end({ prettyPrint: true, indent: "  " });
}

function buildSyuushiFlgSection(reportData: ReportData): XMLBuilder {
  const flagString = ReportData.buildSyuushiUmuFlg(reportData);

  const frag = create().ele("SYUUSHI_UMU_FLG");
  frag.ele("SYUUSHI_UMU").txt(flagString);

  return frag;
}

export { KNOWN_FORM_IDS };

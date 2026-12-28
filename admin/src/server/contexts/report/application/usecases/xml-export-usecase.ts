import "server-only";

import * as iconv from "iconv-lite";
import {
  serializeReportData,
  KNOWN_FORM_IDS,
} from "@/server/contexts/report/domain/services/report-serializer";
import { ReportAmountLimitError } from "@/server/contexts/report/domain/errors/report-amount-limit-error";
import { ReportData } from "@/server/contexts/report/domain/models/report-data";
import { SummaryData } from "@/server/contexts/report/domain/models/summary-data";
import { buildReportFilename } from "@/server/contexts/report/domain/models/report-filename";
import type { DonationAssembler } from "@/server/contexts/report/application/services/donation-assembler";
import type { ExpenseAssembler } from "@/server/contexts/report/application/services/expense-assembler";
import type { IncomeAssembler } from "@/server/contexts/report/application/services/income-assembler";
import type { IOrganizationReportProfileRepository } from "@/server/contexts/report/domain/repositories/organization-report-profile-repository.interface";

export { KNOWN_FORM_IDS };

interface XmlExportInput {
  politicalOrganizationId: string;
  financialYear: number;
}

interface XmlExportResult {
  xml: string;
  shiftJisBuffer: Buffer;
  filename: string;
  reportData: ReportData;
}

export class XmlExportUsecase {
  constructor(
    private profileRepository: IOrganizationReportProfileRepository,
    private donationAssembler: DonationAssembler,
    private incomeAssembler: IncomeAssembler,
    private expenseAssembler: ExpenseAssembler,
  ) {}

  async execute(input: XmlExportInput): Promise<XmlExportResult> {
    const reportData = await this.assembleReportData(input);

    const summaryErrors = SummaryData.validate(ReportData.getSummary(reportData));
    if (summaryErrors.length > 0) {
      throw new ReportAmountLimitError(summaryErrors);
    }

    const xml = serializeReportData(reportData);

    const shiftJisBuffer = iconv.encode(xml, "shift_jis");

    const slug = await this.profileRepository.getOrganizationSlug(input.politicalOrganizationId);
    const filename = buildReportFilename(input.financialYear, slug, new Date());

    return {
      xml,
      shiftJisBuffer,
      filename,
      reportData,
    };
  }

  private async assembleReportData(input: XmlExportInput): Promise<ReportData> {
    const assemblerInput = {
      politicalOrganizationId: input.politicalOrganizationId,
      financialYear: input.financialYear,
    };

    const [profile, donations, income, expenses] = await Promise.all([
      this.profileRepository.findByOrganizationIdAndYear(
        input.politicalOrganizationId,
        input.financialYear,
      ),
      this.donationAssembler.assemble(assemblerInput),
      this.incomeAssembler.assemble(assemblerInput),
      this.expenseAssembler.assemble(assemblerInput),
    ]);

    if (!profile) {
      throw new Error(
        `Profile not found for organization ${input.politicalOrganizationId} and year ${input.financialYear}`,
      );
    }

    return {
      profile,
      donations,
      income,
      expenses,
    };
  }
}

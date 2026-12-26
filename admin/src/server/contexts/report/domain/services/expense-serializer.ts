import { fragment } from "xmlbuilder2";
import type { XMLBuilder } from "xmlbuilder2/lib/interfaces";
import type {
  AdvertisingExpenseSection,
  DonationGrantExpenseSection,
  ElectionExpenseSection,
  FundraisingPartyExpenseSection,
  OfficeExpenseSection,
  OrganizationExpenseSection,
  OtherBusinessExpenseSection,
  OtherPoliticalExpenseSection,
  PublicationExpenseSection,
  ResearchExpenseSection,
  SuppliesExpenseSection,
  UtilityExpenseSection,
} from "@/server/contexts/report/domain/models/expense-transaction";
import {
  formatAmount,
  formatWarekiDate,
} from "@/server/contexts/report/domain/services/serializer-utils";

export function serializeExpenseSection(
  utilitySection: UtilityExpenseSection,
  suppliesSection: SuppliesExpenseSection,
  officeSection: OfficeExpenseSection,
): XMLBuilder {
  const frag = fragment();
  const root = frag.ele("SYUUSHI07_14");

  const kubunMappings: Array<{
    tag: string;
    section: UtilityExpenseSection | SuppliesExpenseSection | OfficeExpenseSection;
  }> = [
    { tag: "KUBUN1", section: utilitySection },
    { tag: "KUBUN2", section: suppliesSection },
    { tag: "KUBUN3", section: officeSection },
  ];

  for (const { tag, section } of kubunMappings) {
    const kubun = root.ele(tag);
    serializeExpenseKubun(kubun, section);
  }

  return frag;
}

function serializeExpenseKubun(
  kubunElement: XMLBuilder,
  section: UtilityExpenseSection | SuppliesExpenseSection | OfficeExpenseSection,
): void {
  const sheet = kubunElement.ele("SHEET");

  sheet.ele("KINGAKU_GK").txt(formatAmount(section.totalAmount));

  if (section.underThresholdAmount > 0) {
    sheet.ele("SONOTA_GK").txt(formatAmount(section.underThresholdAmount));
  } else {
    sheet.ele("SONOTA_GK");
  }

  for (const row of section.rows) {
    const rowEle = sheet.ele("ROW");
    rowEle.ele("ICHIREN_NO").txt(row.ichirenNo);
    rowEle.ele("MOKUTEKI").txt(row.mokuteki);
    rowEle.ele("KINGAKU").txt(formatAmount(row.kingaku));
    rowEle.ele("DT").txt(formatWarekiDate(row.dt));
    rowEle.ele("NM").txt(row.nm);
    rowEle.ele("ADR").txt(row.adr);

    if (row.bikou) {
      rowEle.ele("BIKOU").txt(row.bikou);
    } else {
      rowEle.ele("BIKOU");
    }

    if (row.ryousyu !== undefined) {
      rowEle.ele("RYOUSYU").txt(row.ryousyu.toString());
    }

    if (row.koufukin !== undefined) {
      rowEle.ele("KOUFUKIN").txt(row.koufukin.toString());
    }
  }
}

export interface PoliticalActivityExpenseSections {
  organizationExpenses: OrganizationExpenseSection[];
  electionExpenses: ElectionExpenseSection[];
  publicationExpenses: PublicationExpenseSection[];
  advertisingExpenses: AdvertisingExpenseSection[];
  fundraisingPartyExpenses: FundraisingPartyExpenseSection[];
  otherBusinessExpenses: OtherBusinessExpenseSection[];
  researchExpenses: ResearchExpenseSection[];
  donationGrantExpenses: DonationGrantExpenseSection[];
  otherPoliticalExpenses: OtherPoliticalExpenseSection[];
}

export function serializePoliticalActivityExpenseSection(
  sections: PoliticalActivityExpenseSections,
): XMLBuilder {
  const frag = fragment();
  const root = frag.ele("SYUUSHI07_15");

  const kubunMappings: Array<{
    tag: string;
    sectionList: PoliticalActivitySection[];
  }> = [
    { tag: "KUBUN1", sectionList: sections.organizationExpenses },
    { tag: "KUBUN2", sectionList: sections.electionExpenses },
    { tag: "KUBUN3", sectionList: sections.publicationExpenses },
    { tag: "KUBUN4", sectionList: sections.advertisingExpenses },
    { tag: "KUBUN5", sectionList: sections.fundraisingPartyExpenses },
    { tag: "KUBUN6", sectionList: sections.otherBusinessExpenses },
    { tag: "KUBUN7", sectionList: sections.researchExpenses },
    { tag: "KUBUN8", sectionList: sections.donationGrantExpenses },
    { tag: "KUBUN9", sectionList: sections.otherPoliticalExpenses },
  ];

  for (const { tag, sectionList } of kubunMappings) {
    const kubun = root.ele(tag);
    serializePoliticalActivityKubunSections(kubun, sectionList);
  }

  return frag;
}

type PoliticalActivitySection =
  | OrganizationExpenseSection
  | ElectionExpenseSection
  | PublicationExpenseSection
  | AdvertisingExpenseSection
  | FundraisingPartyExpenseSection
  | OtherBusinessExpenseSection
  | ResearchExpenseSection
  | DonationGrantExpenseSection
  | OtherPoliticalExpenseSection;

function serializePoliticalActivityKubunSections(
  kubunElement: XMLBuilder,
  sectionList: PoliticalActivitySection[],
): void {
  if (sectionList.length === 0) {
    serializePoliticalActivitySheet(kubunElement, {
      himoku: "",
      totalAmount: 0,
      underThresholdAmount: 0,
      rows: [],
    });
    return;
  }

  for (const section of sectionList) {
    serializePoliticalActivitySheet(kubunElement, section);
  }
}

function serializePoliticalActivitySheet(
  kubunElement: XMLBuilder,
  section: PoliticalActivitySection,
): void {
  const sheet = kubunElement.ele("SHEET");

  if (section.himoku) {
    sheet.ele("HIMOKU").txt(section.himoku);
  } else {
    sheet.ele("HIMOKU");
  }

  sheet.ele("KINGAKU_GK").txt(formatAmount(section.totalAmount));

  if (section.underThresholdAmount > 0) {
    sheet.ele("SONOTA_GK").txt(formatAmount(section.underThresholdAmount));
  } else {
    sheet.ele("SONOTA_GK");
  }

  for (const row of section.rows) {
    const rowEle = sheet.ele("ROW");
    rowEle.ele("ICHIREN_NO").txt(row.ichirenNo);
    rowEle.ele("MOKUTEKI").txt(row.mokuteki);
    rowEle.ele("KINGAKU").txt(formatAmount(row.kingaku));
    rowEle.ele("DT").txt(formatWarekiDate(row.dt));
    rowEle.ele("NM").txt(row.nm);
    rowEle.ele("ADR").txt(row.adr);

    if (row.bikou) {
      rowEle.ele("BIKOU").txt(row.bikou);
    } else {
      rowEle.ele("BIKOU");
    }

    if (row.ryousyu !== undefined) {
      rowEle.ele("RYOUSYU").txt(row.ryousyu.toString());
    }

    if (row.koufukin !== undefined) {
      rowEle.ele("KOUFUKIN").txt(row.koufukin.toString());
    }
  }
}

import { SUMMARY_AMOUNT_MAX } from "@/server/contexts/report/domain/models/summary-data";
import {
  type ValidationError,
  ValidationErrorCode,
} from "@/server/contexts/report/domain/types/validation";

// why: 様式その1 の日付は和暦の ge/m/d（例: R7/1/15）で記載する
type WarekiDateText = string;

export interface Representative {
  lastName: string;
  firstName: string;
}

export interface Accountant {
  lastName: string;
  firstName: string;
}

export interface ContactPerson {
  id: string;
  lastName: string;
  firstName: string;
  tel: string;
}

export interface FundManagementApplicant {
  lastName: string;
  firstName: string;
}

export interface FundManagementPeriod {
  id: string;
  from: WarekiDateText;
  to: WarekiDateText;
}

export interface FundManagement {
  publicPositionName?: string;
  publicPositionType?: "1" | "2" | "3" | "4";
  applicant?: FundManagementApplicant;
  periods?: FundManagementPeriod[];
}

export interface DietMember {
  id: string;
  lastName: string;
  firstName: string;
  // why: 様式その1 のコード値（1: 衆議院議員、2: 参議院議員）
  chamber: "1" | "2";
  positionType: "1" | "2" | "3" | "4";
}

export interface DietMemberPeriod {
  id: string;
  from: WarekiDateText;
  to: WarekiDateText;
}

export interface DietMemberRelation {
  type: "0" | "1" | "2" | "3";
  members?: DietMember[];
  periods?: DietMemberPeriod[];
}

export interface OrganizationReportProfileDetails {
  representative?: Representative;
  accountant?: Accountant;
  contactPersons?: ContactPerson[];
  organizationType?: string;
  activityArea?: "1" | "2";
  fundManagement?: FundManagement;
  dietMemberRelation?: DietMemberRelation;
  specificPartyDate?: WarekiDateText;
  previousYearCarryover?: number;
}

export interface OrganizationReportProfile {
  id: string;
  politicalOrganizationId: string;
  financialYear: number;
  officialName: string | null;
  officialNameKana: string | null;
  officeAddress: string | null;
  officeAddressBuilding: string | null;
  details: OrganizationReportProfileDetails;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateOrganizationReportProfileInput {
  politicalOrganizationId: string;
  financialYear: number;
  officialName?: string | null;
  officialNameKana?: string | null;
  officeAddress?: string | null;
  officeAddressBuilding?: string | null;
  details?: OrganizationReportProfileDetails;
}

export interface UpdateOrganizationReportProfileInput {
  officialName?: string | null;
  officialNameKana?: string | null;
  officeAddress?: string | null;
  officeAddressBuilding?: string | null;
  details?: OrganizationReportProfileDetails;
}

export const ORGANIZATION_REPORT_PROFILE_LIMITS = {
  officialName: 120,
  officialNameKana: 120,
  officeAddress: 80,
  officeAddressBuilding: 60,
  personName: 30,
  tel: 20,
  publicPositionName: 50,
  date: 20,
  organizationType: 2,
  // why: 様式その1 には TANTOU1〜TANTOU3 の 3 人分の欄しか無い
  contactPersons: 3,
  fundManagementPeriods: 3,
  // why: 様式その1 には GIIN1〜GIIN3 の 3 人分の欄しか無い
  dietMembers: 3,
  dietMemberPeriods: 3,
  previousYearCarryover: SUMMARY_AMOUNT_MAX,
} as const;

const LIMITS = ORGANIZATION_REPORT_PROFILE_LIMITS;

function maxLengthError(
  path: string,
  value: string | null | undefined,
  max: number,
  label: string,
): ValidationError[] {
  if (!value || value.length <= max) return [];
  return [
    {
      path,
      code: ValidationErrorCode.MAX_LENGTH_EXCEEDED,
      message: `${label}は${max}文字以内で入力してください`,
      severity: "error",
    },
  ];
}

function maxCountError(
  path: string,
  items: unknown[] | undefined,
  max: number,
  label: string,
): ValidationError[] {
  if (!items || items.length <= max) return [];
  return [
    {
      path,
      code: ValidationErrorCode.MAX_COUNT_EXCEEDED,
      message: `${label}は${max}件まで登録できます`,
      severity: "error",
    },
  ];
}

function personNameErrors(
  path: string,
  person: { lastName?: string; firstName?: string } | undefined,
  label: string,
): ValidationError[] {
  if (!person) return [];
  return [
    ...maxLengthError(`${path}.lastName`, person.lastName, LIMITS.personName, `${label}の姓`),
    ...maxLengthError(`${path}.firstName`, person.firstName, LIMITS.personName, `${label}の名`),
  ];
}

function periodErrors(
  path: string,
  periods: { from: string; to: string }[] | undefined,
  label: string,
): ValidationError[] {
  return (periods ?? []).flatMap((period, i) => [
    ...maxLengthError(
      `${path}[${i}].from`,
      period.from,
      LIMITS.date,
      `${label}（${i + 1}件目）の開始日`,
    ),
    ...maxLengthError(
      `${path}[${i}].to`,
      period.to,
      LIMITS.date,
      `${label}（${i + 1}件目）の終了日`,
    ),
  ]);
}

function previousYearCarryoverErrors(value: number | undefined): ValidationError[] {
  if (value === undefined) return [];
  if (Number.isInteger(value) && value >= 0 && value <= LIMITS.previousYearCarryover) return [];
  return [
    {
      path: "profile.details.previousYearCarryover",
      code: ValidationErrorCode.INVALID_VALUE,
      message: "前年繰越額は0以上12桁以内の整数で入力してください",
      severity: "error",
    },
  ];
}

function validateLimits(profile: UpdateOrganizationReportProfileInput): ValidationError[] {
  const details = profile.details ?? {};
  const contactPersons = details.contactPersons;
  const fundManagement = details.fundManagement;
  const dietMemberRelation = details.dietMemberRelation;

  return [
    ...maxLengthError(
      "profile.officialName",
      profile.officialName,
      LIMITS.officialName,
      "政治団体の名称",
    ),
    ...maxLengthError(
      "profile.officialNameKana",
      profile.officialNameKana,
      LIMITS.officialNameKana,
      "政治団体の名称（ふりがな）",
    ),
    ...maxLengthError(
      "profile.officeAddress",
      profile.officeAddress,
      LIMITS.officeAddress,
      "主たる事務所の所在地",
    ),
    ...maxLengthError(
      "profile.officeAddressBuilding",
      profile.officeAddressBuilding,
      LIMITS.officeAddressBuilding,
      "主たる事務所の建物名等",
    ),
    ...personNameErrors("profile.details.representative", details.representative, "代表者"),
    ...personNameErrors("profile.details.accountant", details.accountant, "会計責任者"),
    ...maxCountError(
      "profile.details.contactPersons",
      contactPersons,
      LIMITS.contactPersons,
      "事務担当者",
    ),
    ...(contactPersons ?? []).flatMap((person, i) => [
      ...personNameErrors(
        `profile.details.contactPersons[${i}]`,
        person,
        `事務担当者（${i + 1}人目）`,
      ),
      ...maxLengthError(
        `profile.details.contactPersons[${i}].tel`,
        person.tel,
        LIMITS.tel,
        `事務担当者（${i + 1}人目）の電話番号`,
      ),
    ]),
    ...maxLengthError(
      "profile.details.organizationType",
      details.organizationType,
      LIMITS.organizationType,
      "団体区分",
    ),
    ...maxLengthError(
      "profile.details.fundManagement.publicPositionName",
      fundManagement?.publicPositionName,
      LIMITS.publicPositionName,
      "資金管理団体の公職の名称",
    ),
    ...personNameErrors(
      "profile.details.fundManagement.applicant",
      fundManagement?.applicant,
      "資金管理団体の届出者",
    ),
    ...maxCountError(
      "profile.details.fundManagement.periods",
      fundManagement?.periods,
      LIMITS.fundManagementPeriods,
      "資金管理団体の指定期間",
    ),
    ...periodErrors(
      "profile.details.fundManagement.periods",
      fundManagement?.periods,
      "資金管理団体の指定期間",
    ),
    ...maxCountError(
      "profile.details.dietMemberRelation.members",
      dietMemberRelation?.members,
      LIMITS.dietMembers,
      "国会議員関係政治団体の議員",
    ),
    ...(dietMemberRelation?.members ?? []).flatMap((member, i) =>
      personNameErrors(
        `profile.details.dietMemberRelation.members[${i}]`,
        member,
        `国会議員関係政治団体の議員（${i + 1}人目）`,
      ),
    ),
    ...maxCountError(
      "profile.details.dietMemberRelation.periods",
      dietMemberRelation?.periods,
      LIMITS.dietMemberPeriods,
      "国会議員関係政治団体の指定期間",
    ),
    ...periodErrors(
      "profile.details.dietMemberRelation.periods",
      dietMemberRelation?.periods,
      "国会議員関係政治団体の指定期間",
    ),
    ...maxLengthError(
      "profile.details.specificPartyDate",
      details.specificPartyDate,
      LIMITS.date,
      "特定パーティーの開催日",
    ),
    ...previousYearCarryoverErrors(details.previousYearCarryover),
  ];
}

function validateRequired(profile: OrganizationReportProfile): ValidationError[] {
  const errors: ValidationError[] = [];
  const required = (path: string, message: string) =>
    errors.push({ path, code: ValidationErrorCode.REQUIRED, message, severity: "error" });

  if (!profile.financialYear) {
    required("profile.financialYear", "報告年が入力されていません");
  } else if (profile.financialYear < 1000 || profile.financialYear > 9999) {
    errors.push({
      path: "profile.financialYear",
      code: ValidationErrorCode.INVALID_FORMAT,
      message: "報告年は4桁の数字で入力してください",
      severity: "error",
    });
  }

  if (!profile.officialName) {
    required("profile.officialName", "政治団体の名称が入力されていません");
  }
  if (!profile.officialNameKana) {
    required("profile.officialNameKana", "政治団体の名称（ふりがな）が入力されていません");
  }
  if (!profile.officeAddress) {
    required("profile.officeAddress", "主たる事務所の所在地が入力されていません");
  }

  const representative = profile.details.representative;
  if (!representative) {
    required("profile.details.representative", "代表者の氏名が入力されていません");
  } else {
    if (!representative.lastName) {
      required("profile.details.representative.lastName", "代表者の姓が入力されていません");
    }
    if (!representative.firstName) {
      required("profile.details.representative.firstName", "代表者の名が入力されていません");
    }
  }

  const accountant = profile.details.accountant;
  if (!accountant) {
    required("profile.details.accountant", "会計責任者の氏名が入力されていません");
  } else {
    if (!accountant.lastName) {
      required("profile.details.accountant.lastName", "会計責任者の姓が入力されていません");
    }
    if (!accountant.firstName) {
      required("profile.details.accountant.firstName", "会計責任者の名が入力されていません");
    }
  }

  const activityArea = profile.details.activityArea;
  if (!activityArea) {
    required("profile.details.activityArea", "活動区域が選択されていません");
  } else if (activityArea !== "1" && activityArea !== "2") {
    errors.push({
      path: "profile.details.activityArea",
      code: ValidationErrorCode.INVALID_VALUE,
      message: "活動区域の値が不正です（1: 二以上の都道府県、2: 一つの都道府県）",
      severity: "error",
    });
  }

  const dietMemberRelation = profile.details.dietMemberRelation;
  if (!dietMemberRelation) {
    required(
      "profile.details.dietMemberRelation",
      "国会議員関係政治団体の区分が選択されていません",
    );
  } else if (!["0", "1", "2", "3"].includes(dietMemberRelation.type)) {
    errors.push({
      path: "profile.details.dietMemberRelation.type",
      code: ValidationErrorCode.INVALID_VALUE,
      message:
        "国会議員関係政治団体の区分の値が不正です（0: 指定無し、1: 1号団体、2: 2号団体、3: 両方）",
      severity: "error",
    });
  }

  return errors;
}

export const OrganizationReportProfile = {
  previousYearCarryover: (profile: OrganizationReportProfile): number =>
    profile.details.previousYearCarryover ?? 0,

  validate: (profile: OrganizationReportProfile): ValidationError[] => [
    ...validateRequired(profile),
    ...validateLimits(profile),
  ],

  validateForSave: (profile: UpdateOrganizationReportProfileInput): ValidationError[] =>
    validateLimits(profile),
} as const;

import { PL_CATEGORIES } from "@/shared/accounting/account-category";
import { DONOR_TYPE_LABELS, type DonorType } from "@/server/contexts/report/domain/models/donor";

const INDIVIDUAL_DONATION_CATEGORIES = [
  // biome-ignore lint/complexity/useLiteralKeys: 日本語キー
  PL_CATEGORIES["個人からの寄附"].key,
  PL_CATEGORIES["個人からの寄附（特定寄附）"].key,
] as const;

const CORPORATE_DONATION_CATEGORIES = [
  // biome-ignore lint/complexity/useLiteralKeys: 日本語キー
  PL_CATEGORIES["法人その他の団体からの寄附"].key,
] as const;

const POLITICAL_DONATION_CATEGORIES = [
  // biome-ignore lint/complexity/useLiteralKeys: 日本語キー
  PL_CATEGORIES["政治団体からの寄附"].key,
] as const;

const ALL_DONOR_TYPE_CATEGORIES = [
  // biome-ignore lint/complexity/useLiteralKeys: 日本語キー
  PL_CATEGORIES["寄附のあっせんによるもの"].key,
  // biome-ignore lint/complexity/useLiteralKeys: 日本語キー
  PL_CATEGORIES["政治資金パーティーの対価に係る収入"].key,
  // biome-ignore lint/complexity/useLiteralKeys: 日本語キー
  PL_CATEGORIES["政治資金パーティー対価のあっせんによるもの"].key,
] as const;

export const DONOR_REQUIRED_CATEGORIES = [
  ...INDIVIDUAL_DONATION_CATEGORIES,
  ...CORPORATE_DONATION_CATEGORIES,
  ...POLITICAL_DONATION_CATEGORIES,
  ...ALL_DONOR_TYPE_CATEGORIES,
] as const;

type DonorRequiredCategory = (typeof DONOR_REQUIRED_CATEGORIES)[number];

const categoryAllowedDonorTypes: Record<string, DonorType[]> = {
  ...Object.fromEntries(
    INDIVIDUAL_DONATION_CATEGORIES.map((key) => [key, ["individual" as const]]),
  ),
  ...Object.fromEntries(
    CORPORATE_DONATION_CATEGORIES.map((key) => [key, ["corporation" as const]]),
  ),
  ...Object.fromEntries(
    POLITICAL_DONATION_CATEGORIES.map((key) => [key, ["political_organization" as const]]),
  ),
  ...Object.fromEntries(
    ALL_DONOR_TYPE_CATEGORIES.map((key) => [
      key,
      ["individual" as const, "corporation" as const, "political_organization" as const],
    ]),
  ),
};

export function isDonorRequired(categoryKey: string): boolean {
  return DONOR_REQUIRED_CATEGORIES.includes(categoryKey as DonorRequiredCategory);
}

export function getAllowedDonorTypes(categoryKey: string): DonorType[] {
  return categoryAllowedDonorTypes[categoryKey] ?? [];
}

export function isDonorTypeAllowedForCategory(categoryKey: string, donorType: DonorType): boolean {
  const allowedTypes = getAllowedDonorTypes(categoryKey);
  return allowedTypes.includes(donorType);
}

function categoryDisplayName(categoryKey: string, friendlyCategory: string | null): string {
  if (friendlyCategory) {
    return friendlyCategory;
  }
  const accountName = Object.entries(PL_CATEGORIES).find(
    ([, mapping]) => mapping.key === categoryKey,
  )?.[0];
  return accountName ?? categoryKey;
}

export function donorTypeRejectionReasonForCategory(
  transaction: { categoryKey: string; friendlyCategory: string | null },
  donorType: DonorType,
): string | null {
  if (isDonorTypeAllowedForCategory(transaction.categoryKey, donorType)) {
    return null;
  }
  const categoryName = categoryDisplayName(transaction.categoryKey, transaction.friendlyCategory);
  return `カテゴリ '${categoryName}' に対して寄付者種別 '${DONOR_TYPE_LABELS[donorType]}' は指定できません`;
}

export function getCommonAllowedDonorTypes(categoryKeys: string[]): DonorType[] {
  if (categoryKeys.length === 0) {
    return [];
  }

  const allDonorTypes: DonorType[] = ["individual", "corporation", "political_organization"];

  return allDonorTypes.filter((donorType) =>
    categoryKeys.every((categoryKey) => isDonorTypeAllowedForCategory(categoryKey, donorType)),
  );
}

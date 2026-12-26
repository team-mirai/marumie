const CATEGORY_DESCRIPTIONS: Record<string, string> = {
  transportation: "航空券をのぞく電車・バス・タクシー代",
};

export function researchFundCategoryDescription(accountKey: string): string | undefined {
  return CATEGORY_DESCRIPTIONS[accountKey];
}

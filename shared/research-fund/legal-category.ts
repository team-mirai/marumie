export interface ResearchFundLegalCategory {
  readonly key: string;
  readonly label: string;
}

export interface LegalCategorySourceAccount {
  readonly legalCategoryKey: string | null;
  readonly legalLabel: string | null;
}

export type LegalCategoryCatalog = ReadonlyMap<string, ResearchFundLegalCategory>;

export function buildLegalCategoryCatalog(
  accounts: readonly LegalCategorySourceAccount[],
): LegalCategoryCatalog {
  const categories = new Map<string, ResearchFundLegalCategory>();
  for (const account of accounts) {
    if (!account.legalCategoryKey || !account.legalLabel) continue;
    if (!categories.has(account.legalCategoryKey))
      categories.set(account.legalCategoryKey, {
        key: account.legalCategoryKey,
        label: account.legalLabel,
      });
  }
  return new Map(
    [...categories.entries()].sort(([, a], [, b]) =>
      a.label < b.label ? -1 : a.label > b.label ? 1 : 0,
    ),
  );
}

export function legalCategoryOverrideOf(
  overrideKey: string | null | undefined,
  catalog: LegalCategoryCatalog,
): ResearchFundLegalCategory | null {
  if (overrideKey === null || overrideKey === undefined) return null;
  const category = catalog.get(overrideKey);
  if (!category)
    throw new Error(`法定区分の上書きに科目マスタに無い区分が指定されています: ${overrideKey}`);
  return category;
}

export function resolveLegalLabel(
  accountLegalLabel: string | null,
  override: ResearchFundLegalCategory | null | undefined,
): string | null {
  return override ? override.label : accountLegalLabel;
}

export function resolveLegalCategoryKey(
  accountLegalCategoryKey: string | null,
  override: ResearchFundLegalCategory | null | undefined,
): string | null {
  return override ? override.key : accountLegalCategoryKey;
}

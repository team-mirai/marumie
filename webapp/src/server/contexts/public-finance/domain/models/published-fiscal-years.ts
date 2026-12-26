const YEARS: readonly number[] = [2025, 2026];

export const PublishedFiscalYears = {
  all: YEARS,

  defaultYear: Math.max(...YEARS),

  includes(year: number): boolean {
    return YEARS.includes(year);
  },
};

const SELECTABLE_YEAR_COUNT = 10;

export function buildReportProfileYearOptions(
  currentYear: number,
  financialYear: number,
): number[] {
  const years = Array.from({ length: SELECTABLE_YEAR_COUNT }, (_, i) => currentYear - i);
  if (years.includes(financialYear)) {
    return years;
  }
  return [...years, financialYear].sort((a, b) => b - a);
}

import { jstDateParts } from "@/shared/date/jst";

export function buildReportFilename(
  financialYear: number,
  slug: string | null,
  exportedAt: Date,
): string {
  const { year, month, day, hours, minutes } = jstDateParts(exportedAt);
  const pad = (value: number) => String(value).padStart(2, "0");
  const exportedDateTime = `${year}${pad(month)}${pad(day)}_${pad(hours)}${pad(minutes)}`;

  const orgSlug = slug ?? "unknown";
  return `report_${financialYear}_${orgSlug}_${exportedDateTime}.xml`;
}

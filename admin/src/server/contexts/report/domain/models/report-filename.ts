import { jstDateParts } from "@/shared/date/jst";

/**
 * 政治資金報告書 XML のダウンロード時のファイル名を組み立てる。
 * 形式: report_{年度}_{団体スラッグ}_{出力日時 YYYYMMDD_HHMM}.xml
 * スラッグが無い団体は "unknown" とする。
 */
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

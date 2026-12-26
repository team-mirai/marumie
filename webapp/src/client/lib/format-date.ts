const jstFormatter = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

function jstDateParts(date: Date): { year: string; month: string; day: string } {
  const parts = jstFormatter.formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return { year: value("year"), month: value("month"), day: value("day") };
}

export function formatUpdatedAt(dateString: string | null): string {
  if (!dateString) return "";
  const { year, month, day } = jstDateParts(new Date(dateString));
  return `${year}.${month}.${day} 更新`;
}

export function formatAsOfDate(date: Date): { text: string; spoken: string } {
  const { year, month, day } = jstDateParts(date);
  return { text: `${year}.${month}.${day}時点`, spoken: `${year}年${month}月${day}日時点` };
}

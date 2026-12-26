const CALENDAR_DATE_FORMAT = /^\d{4}-\d{2}-\d{2}$/;
const CALENDAR_MONTH_FORMAT = /^\d{4}-\d{2}$/;

interface CalendarDateOptions {
  allowYearZero?: boolean;
}

// why: Date は存在しない日（2026-02-30 など）を翌月に繰り上げて解釈するので、解析した日付が入力と一致することまで確かめる
export function isCalendarDate(value: string, options?: CalendarDateOptions): boolean {
  if (!CALENDAR_DATE_FORMAT.test(value)) return false;
  if (options?.allowYearZero === false && value.startsWith("0000-")) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isCalendarMonth(value: string, options?: CalendarDateOptions): boolean {
  return CALENDAR_MONTH_FORMAT.test(value) && isCalendarDate(`${value}-01`, options);
}

export { todayInJst } from "@/shared/date/jst";

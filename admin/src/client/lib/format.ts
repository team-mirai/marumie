import { jstDateParts } from "@/shared/date/jst";

const pad2 = (value: number) => String(value).padStart(2, "0");

export function formatDate(date: Date | string): string {
  const { year, month, day } = jstDateParts(new Date(date));
  return `${year}.${pad2(month)}.${pad2(day)}`;
}

export function formatAmount(amount: number): string {
  return `¥${amount.toLocaleString()}`;
}

export function formatCurrency(amount: number): string {
  return `¥${amount.toLocaleString("ja-JP")}`;
}

export function formatDateTime(date: Date | string): string {
  const { hours, minutes } = jstDateParts(new Date(date));
  return `${formatDate(date)} ${pad2(hours)}:${pad2(minutes)}`;
}

import { jstDateParts } from "@/shared/date/jst";

export function formatAmount(value: number | null | undefined): string {
  if (!Number.isFinite(value ?? null)) {
    return "0";
  }
  const rounded = Math.round(Number(value));
  return rounded.toString();
}

export function formatWarekiDate(date: Date | null | undefined): string {
  if (!date || !(date instanceof Date) || Number.isNaN(date.getTime())) {
    return "";
  }

  const { year, month, day } = jstDateParts(date);

  if (year > 2019 || (year === 2019 && month >= 5)) {
    const reiwaYear = year - 2018;
    return `R${reiwaYear}/${month}/${day}`;
  }

  if (year > 1989 || (year === 1989 && (month > 1 || day >= 8))) {
    const heiseiYear = year - 1988;
    return `H${heiseiYear}/${month}/${day}`;
  }

  if (year > 1926 || (year === 1926 && month === 12 && day >= 25)) {
    const showaYear = year - 1925;
    return `S${showaYear}/${month}/${day}`;
  }

  throw new Error(
    `Unsupported date: ${year}/${month}/${day} (dates before 1926-12-25 are not supported)`,
  );
}

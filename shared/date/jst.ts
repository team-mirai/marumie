export interface JstDateParts {
  year: number;
  month: number;
  day: number;
  hours: number;
  minutes: number;
}

// why: 日本時間は夏時間の無い固定の UTC+9 なので、時差を足して UTC として読めば実行環境のタイムゾーンによらない
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

const shiftToJst = (date: Date): Date => new Date(date.getTime() + JST_OFFSET_MS);

export function jstDateParts(date: Date): JstDateParts {
  const shifted = shiftToJst(date);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hours: shifted.getUTCHours(),
    minutes: shifted.getUTCMinutes(),
  };
}

export function currentYearInJst(now: Date = new Date()): number {
  return jstDateParts(now).year;
}

export function todayInJst(now: Date = new Date()): string {
  return shiftToJst(now).toISOString().slice(0, 10);
}

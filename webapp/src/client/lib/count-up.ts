export const COUNT_UP_DURATION_MS = 800;

export function easeOutQuart(progress: number): number {
  const p = Math.min(1, Math.max(0, progress));
  return 1 - (1 - p) ** 4;
}

export function parseCountUpTarget(text: string): number | null {
  if (!/^-?(\d+|\d{1,3}(,\d{3})+)$/.test(text)) return null;
  return Number(text.replace(/,/g, ""));
}

export function countUpText(target: number, progress: number): string {
  const value = Math.round(target * easeOutQuart(progress));
  // why: JS の toLocaleString は -0 を "-0" と書き出す
  return (value === 0 ? 0 : value).toLocaleString("ja-JP");
}

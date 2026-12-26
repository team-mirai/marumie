export function formatYen(yen: number): string {
  const abs = Math.round(Math.abs(yen) || 0);
  const sign = yen < 0 && abs > 0 ? "-" : "";
  if (abs < 10_000) return `${sign}${abs.toLocaleString("ja-JP")}円`;
  const man = Math.round(abs / 10_000);
  const oku = Math.floor(man / 10_000);
  const rest = man % 10_000;
  if (oku === 0) return `${sign}${rest.toLocaleString("ja-JP")}万円`;
  return `${sign}${oku.toLocaleString("ja-JP")}億${rest ? `${rest.toLocaleString("ja-JP")}万` : ""}円`;
}

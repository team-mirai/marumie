export function formatLinkedPeriod(period: { start: string; end: string } | null): string {
  if (!period) return "—";
  const start = period.start.replaceAll("-", ".");
  const end = period.end.replaceAll("-", ".");
  if (start === end) return start;
  return `${start} 〜 ${period.start.slice(0, 4) === period.end.slice(0, 4) ? end.slice(5) : end}`;
}

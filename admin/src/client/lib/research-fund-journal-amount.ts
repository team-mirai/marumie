// why: 議員課に提出する帳簿では、1 万円を境に支出の扱いが変わる
const EMPHASIS_THRESHOLD = 10_000;

export function isEmphasizedJournalAmount(amount: number): boolean {
  return amount >= EMPHASIS_THRESHOLD;
}

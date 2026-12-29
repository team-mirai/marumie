import { MASKING_CRITERIA_ITEMS } from "./criteria";
import type { Finding } from "./judge";

export type Attempt = { findings: Finding[] } | { error: string };

export interface DocumentResult {
  id: string;
  title: string;
  attempts: Attempt[];
}

interface Tally {
  finding: Finding;
  labels: Set<string>;
  count: number;
}

export function parseRepeat(value: string | undefined): number {
  if (value === undefined || value.trim() === "") return 1;
  const repeat = Number(value);
  if (!Number.isInteger(repeat) || repeat < 1)
    throw new Error(`MASKING_EVALUATION_REPEAT には 1 以上の整数を指定してください: ${value}`);
  return repeat;
}

export function hasFailure(result: DocumentResult): boolean {
  return result.attempts.some((attempt) => "error" in attempt || attempt.findings.length > 0);
}

export function formatDocumentResult(result: DocumentResult): string {
  const total = result.attempts.length;
  const tallies = tally(result);
  const errors = result.attempts.flatMap((attempt, index) =>
    "error" in attempt ? [`- 実行エラー（${index + 1} 回目）：${attempt.error}`] : [],
  );
  const count = (kind: Finding["kind"]) =>
    tallies.filter(({ finding }) => finding.kind === kind).length;
  return [
    `### ${result.id}（${result.title}）：漏れ ${count("leak")} 件・塗りすぎ ${count("overpaint")} 件`,
    "",
    ...(tallies.length + errors.length === 0 ? ["- なし"] : []),
    ...tallies.map((entry) => `- ${describeTally(entry, total)}`),
    ...errors,
  ].join("\n");
}

function tally(result: DocumentResult): Tally[] {
  const tallies = new Map<string, Tally>();
  for (const attempt of result.attempts) {
    if ("error" in attempt) continue;
    for (const finding of attempt.findings) {
      const key = [finding.kind, finding.page, finding.run, finding.start, finding.text].join("\u0000");
      const entry = tallies.get(key) ?? { finding, labels: new Set<string>(), count: 0 };
      entry.count += 1;
      for (const label of finding.labels) entry.labels.add(label);
      tallies.set(key, entry);
    }
  }
  return [...tallies.values()].sort(
    (a, b) =>
      a.finding.kind.localeCompare(b.finding.kind) ||
      a.finding.page - b.finding.page ||
      a.finding.run - b.finding.run ||
      a.finding.start - b.finding.start,
  );
}

function describeTally({ finding, labels, count }: Tally, total: number): string {
  const criterion = MASKING_CRITERIA_ITEMS.find(({ id }) => id === finding.item);
  const notes = [
    `${finding.page} ページ目`,
    ...(finding.text === finding.context ? [] : [`「${finding.context}」の一部`]),
    ...(criterion === undefined ? [] : [`ルールの項目：${criterion.phrase}`]),
    ...(labels.size === 0 ? [] : [`塗った種類：${[...labels].join("、")}`]),
  ];
  const kind = finding.kind === "leak" ? "漏れ" : "塗りすぎ";
  const frequency = total === 1 ? "" : `：${total} 回中 ${count} 回`;
  return `${kind}「${finding.text}」${frequency}（${notes.join("、")}）`;
}

export function formatReport(results: DocumentResult[]): string {
  const totals = results.map((result) => {
    const kinds = tally(result).map(({ finding }) => finding.kind);
    const leaks = kinds.filter((kind) => kind === "leak").length;
    const errors = result.attempts.filter((attempt) => "error" in attempt).length;
    return `| ${result.id} | ${result.title} | ${leaks} | ${kinds.length - leaks} | ${errors} |`;
  });
  return [
    "| 書類 | 種類 | 漏れ | 塗りすぎ | 実行エラー |",
    "|---|---|---|---|---|",
    ...totals,
    "",
    ...results.map((result) => `${formatDocumentResult(result)}\n`),
  ].join("\n");
}

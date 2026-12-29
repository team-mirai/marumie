import type { DocumentMaskingRegion } from "@/server/contexts/research-fund/domain/models/masking-region";
import type { TruthBox, TruthDocument, TruthPage, TruthRun } from "./truth";

export interface Finding {
  kind: "leak" | "overpaint";
  page: number;
  run: number;
  start: number;
  text: string;
  context: string;
  item: string | null;
  labels: string[];
}

type Rect = Pick<DocumentMaskingRegion, "x" | "y" | "width" | "height">;

const LEAK_COVERAGE = 0.8;
const OVERPAINT_COVERAGE = 0.5;
const PADDING_ALLOWANCE = 0.25;
const COVERAGE_DECIMALS = 9;

export function judgeMasking(
  truth: Pick<TruthDocument, "pages">,
  regions: readonly DocumentMaskingRegion[],
): Finding[] {
  return truth.pages.flatMap((page, pageIndex) => {
    const onPage = regions.filter((region) => region.page === pageIndex + 1);
    return page.runs.flatMap((run, runIndex) => judgeRun(page, run, onPage, pageIndex + 1, runIndex));
  });
}

function judgeRun(
  page: TruthPage,
  run: TruthRun,
  regions: DocumentMaskingRegion[],
  pageNumber: number,
  runIndex: number,
): Finding[] {
  if (run.expect === "either") return [];
  const chars = Array.from(run.text);
  const kind = run.expect === "mask" ? "leak" : "overpaint";
  const allowance = (PADDING_ALLOWANCE * run.fontSize) / page.width;
  const withoutPadding = regions.map((region) => narrow(region, allowance));
  const failed = run.boxes.map((box) =>
    kind === "leak"
      ? coverage(box, regions) < LEAK_COVERAGE
      : coverage(box, regions) >= OVERPAINT_COVERAGE && coverage(box, withoutPadding) > 0,
  );

  const findings: Finding[] = [];
  for (let start = 0; start < chars.length; start += 1) {
    if (!failed[start]) continue;
    let end = start;
    while (failed[end + 1]) end += 1;
    const touching = regions.filter((region) =>
      run.boxes.slice(start, end + 1).some((box) => coverage(box, [region]) > 0),
    );
    findings.push({
      kind,
      page: pageNumber,
      run: runIndex,
      start,
      text: chars.slice(start, end + 1).join(""),
      context: run.text,
      item: run.item ?? null,
      labels: [...new Set(touching.map((region) => region.label))],
    });
    start = end;
  }
  return findings;
}

function narrow(region: Rect, allowance: number): Rect {
  return { ...region, x: region.x + allowance, width: region.width - allowance * 2 };
}

function coverage([x, y, width, height]: TruthBox, regions: Rect[]): number {
  const columns = intervals(
    x,
    x + width,
    regions.flatMap((region) => [region.x, region.x + region.width]),
  );
  const rows = intervals(
    y,
    y + height,
    regions.flatMap((region) => [region.y, region.y + region.height]),
  );
  let covered = 0;
  for (const [left, right] of columns)
    for (const [top, bottom] of rows)
      if (regions.some((region) => contains(region, (left + right) / 2, (top + bottom) / 2)))
        covered += (right - left) * (bottom - top);
  return Number((covered / (width * height)).toFixed(COVERAGE_DECIMALS));
}

function intervals(start: number, end: number, edges: number[]): [number, number][] {
  const inside = edges.filter((edge) => edge > start && edge < end).sort((a, b) => a - b);
  const points = [start, ...inside, end];
  return points.slice(1).map((point, index) => [points[index], point]);
}

function contains(region: Rect, x: number, y: number): boolean {
  return (
    x >= region.x && x < region.x + region.width && y >= region.y && y < region.y + region.height
  );
}

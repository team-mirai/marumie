import type { MaskingLabel } from "@/server/contexts/research-fund/domain/models/masking-label";
import type {
  LabeledMaskingRegion,
  MaskingRegion,
} from "@/server/contexts/research-fund/domain/models/masking-region";
import type { PageText, TextChar } from "@/server/contexts/research-fund/domain/models/page-text";

export interface MaskingTarget {
  lineIndex: number | null;
  text: string;
  label: MaskingLabel;
  start?: number;
}

export interface MaskingOccurrenceTarget {
  lineIndex: number | null;
  text: string;
  label: MaskingLabel;
  occurrence: number | null;
}

interface LocatedMaskingTargets {
  regions: LabeledMaskingRegion[];
  unresolved: MaskingTarget[];
}

// why: OCR が返す文字の区切りは推定なので、値の端の文字が塗り残らないよう少し広げる
const PADDING_RATIO = 0.2;

const MAX_GAP_ALONG_LINE = 5;
const MAX_GAP_ACROSS_LINE = 0.25;
const OVERSIZED_CHAR_RATIO = 3;

export const DASHES = /[‐‑‒–—―−]/g;

export function locateMaskingTargets(
  text: PageText,
  targets: MaskingTarget[],
  page: { width: number; height: number },
): LocatedMaskingTargets {
  const lines = text.lines.map((line) => normalizeLine(line.chars));
  const regions: LabeledMaskingRegion[] = [];
  const unresolved: MaskingTarget[] = [];

  for (const target of targets) {
    const needle = normalizeForMatching(target.text);
    if (needle === "") continue;
    const hinted =
      target.lineIndex !== null && target.lineIndex >= 0 && target.lineIndex < lines.length
        ? target.lineIndex
        : null;

    let spans = hinted === null ? [] : findHintedSpans(lines[hinted], needle, target.start);
    if (spans.length === 0) spans = lines.flatMap((line) => findSpans(line, needle));
    if (spans.length === 0) spans = findWrappedSpans(lines, needle);
    if (spans.length === 0 && hinted !== null) {
      const chars = text.lines[hinted].chars;
      if (chars.length > 0) spans = [chars];
    }
    if (spans.length === 0) {
      unresolved.push(target);
      continue;
    }
    const located = spans.flatMap((span) =>
      regionsOf(span, page).map((region) => ({ ...region, label: target.label })),
    );
    if (located.length === 0) unresolved.push(target);
    else
      regions.push(
        ...located.filter((region) => !regions.some((other) => sameRegion(region, other))),
      );
  }
  return { regions, unresolved };
}

export function locateMaskingOccurrence(
  text: PageText,
  target: MaskingOccurrenceTarget,
  page: { width: number; height: number },
): LabeledMaskingRegion[] {
  const needle = normalizeForMatching(target.text);
  if (needle === "") return [];
  const lines = target.lineIndex === null ? text.lines : [text.lines[target.lineIndex]];
  const spans = lines.flatMap((line) =>
    line === undefined ? [] : findSpans(normalizeLine(line.chars), needle),
  );
  const span = selectOccurrence(spans, target);
  if (span === null) return [];
  return regionsOf(span, page).map((region) => ({ ...region, label: target.label }));
}

function selectOccurrence(
  spans: TextChar[][],
  { lineIndex, occurrence }: MaskingOccurrenceTarget,
): TextChar[] | null {
  const countedWithinLine = lineIndex !== null && occurrence !== null;
  if (spans.length > 1 && !countedWithinLine) return null;
  return spans[(occurrence ?? 1) - 1] ?? null;
}

function regionsOf(span: TextChar[], page: { width: number; height: number }): MaskingRegion[] {
  return groupAdjacentBoxes(visibleBoxes(span)).flatMap((box) => {
    const region = clip(pad(box), page);
    return region === null ? [] : [region];
  });
}

function sameRegion(a: MaskingRegion, b: MaskingRegion): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

interface NormalizedLine {
  chars: TextChar[];
  normalized: string;
  firsts: number[];
  lasts: number[];
}

// why: NFKC は半角カナと濁点・半濁点を 1 文字に合成するので、文字ごとに正規化しても行全体の正規化と同じ結果になるよう前の文字と合わせる
function normalizeLine(chars: TextChar[]): NormalizedLine {
  const pieces: { text: string; first: number; last: number }[] = [];
  chars.forEach((char, index) => {
    for (const piece of normalizeForMatching(char.text)) {
      const previous = pieces.at(-1);
      if (previous !== undefined && /^\p{M}$/u.test(piece)) {
        const composed = (previous.text + piece).normalize("NFC");
        if (Array.from(composed).length === 1) {
          previous.text = composed;
          previous.last = index;
          continue;
        }
      }
      pieces.push({ text: piece, first: index, last: index });
    }
  });
  let normalized = "";
  const firsts: number[] = [];
  const lasts: number[] = [];
  for (const piece of pieces) {
    normalized += piece.text;
    for (let unit = 0; unit < piece.text.length; unit += 1) {
      firsts.push(piece.first);
      lasts.push(piece.last);
    }
  }
  return { chars, normalized, firsts, lasts };
}

export function normalizeForMatching(value: string): string {
  return value.normalize("NFKC").replace(DASHES, "-").replace(/\s/g, "").toUpperCase();
}

function findHintedSpans(
  line: NormalizedLine,
  needle: string,
  start: number | undefined,
): TextChar[][] {
  if (start !== undefined && line.normalized.startsWith(needle, start))
    return [spanAt(line, start, needle.length)];
  return findSpans(line, needle);
}

function spanAt(line: NormalizedLine, from: number, length: number): TextChar[] {
  return line.chars.slice(line.firsts[from], line.lasts[from + length - 1] + 1);
}

function findSpans(line: NormalizedLine, needle: string): TextChar[][] {
  const spans: TextChar[][] = [];
  let from = line.normalized.indexOf(needle);
  while (from !== -1) {
    spans.push(spanAt(line, from, needle.length));
    from = line.normalized.indexOf(needle, from + needle.length);
  }
  return spans;
}

function findWrappedSpans(lines: NormalizedLine[], needle: string): TextChar[][] {
  const splits = Array.from(needle.matchAll(/-(?=.)/g), (match) => match.index + 1);
  return lines.slice(0, -1).flatMap((line, index) => {
    for (const split of splits) {
      const heads = findSpans(line, needle.slice(0, split));
      const tails = findSpans(lines[index + 1], needle.slice(split));
      if (heads.length > 0 && tails.length > 0) return [...heads, ...tails];
    }
    return [];
  });
}

function visibleBoxes(span: TextChar[]): MaskingRegion[] {
  const boxes = span
    .filter((char) => char.text.trim() !== "" && (char.box.width > 0 || char.box.height > 0))
    .map((char) => char.box);
  const limit = medianSize(boxes) * OVERSIZED_CHAR_RATIO;
  const isOversized = (box: MaskingRegion) => box.width > limit && box.height > limit;
  return boxes.flatMap((box, index) => {
    if (!isOversized(box)) return [box];
    const neighbor =
      boxes
        .slice(0, index)
        .filter((other) => !isOversized(other))
        .at(-1) ?? boxes.slice(index + 1).find((other) => !isOversized(other));
    const kept =
      neighbor === undefined ? null : intersect(box, expand(neighbor, medianSize(boxes)));
    return kept === null ? [] : [kept];
  });
}

function groupAdjacentBoxes(boxes: MaskingRegion[]): MaskingRegion[] {
  const size = medianSize(boxes);
  const horizontal = isHorizontal(boxes, size);
  const isAdjacent = (a: MaskingRegion, b: MaskingRegion) => {
    const gapX = gap(a.x, a.width, b.x, b.width);
    const gapY = gap(a.y, a.height, b.y, b.height);
    const [along, across] = horizontal ? [gapX, gapY] : [gapY, gapX];
    return along <= size * MAX_GAP_ALONG_LINE && across <= size * MAX_GAP_ACROSS_LINE;
  };
  let groups: MaskingRegion[] = [];
  for (const box of boxes) {
    const adjacent = groups.filter((group) => isAdjacent(group, box));
    groups = [...groups.filter((group) => !adjacent.includes(group)), union([...adjacent, box])];
  }
  return groups.filter((group) => group.width > 0 && group.height > 0);
}

function isHorizontal(boxes: MaskingRegion[], size: number): boolean {
  const steps = boxes
    .slice(1)
    .map((box, index) => {
      const previous = boxes[index];
      return {
        x: Math.abs(box.x + box.width / 2 - (previous.x + previous.width / 2)),
        y: Math.abs(box.y + box.height / 2 - (previous.y + previous.height / 2)),
      };
    })
    .filter((step) => Math.max(step.x, step.y) <= size * MAX_GAP_ALONG_LINE);
  return steps.filter((step) => step.x >= step.y).length * 2 >= steps.length;
}

function medianSize(boxes: MaskingRegion[]): number {
  const sizes = boxes.map((box) => Math.max(box.width, box.height)).sort((a, b) => a - b);
  return sizes[Math.floor((sizes.length - 1) / 2)] ?? 0;
}

function gap(startA: number, lengthA: number, startB: number, lengthB: number): number {
  return Math.max(0, startB - (startA + lengthA), startA - (startB + lengthB));
}

function union(boxes: MaskingRegion[]): MaskingRegion {
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function intersect(a: MaskingRegion, b: MaskingRegion): MaskingRegion | null {
  const left = Math.max(a.x, b.x);
  const top = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  if (right <= left || bottom <= top) return null;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function pad(region: MaskingRegion): MaskingRegion {
  return expand(region, region.height * PADDING_RATIO);
}

function expand(region: MaskingRegion, padding: number): MaskingRegion {
  return {
    x: region.x - padding,
    y: region.y - padding,
    width: region.width + padding * 2,
    height: region.height + padding * 2,
  };
}

function clip(
  region: MaskingRegion,
  page: { width: number; height: number },
): MaskingRegion | null {
  const left = Math.max(0, Math.floor(region.x));
  const top = Math.max(0, Math.floor(region.y));
  const right = Math.min(page.width, Math.ceil(region.x + region.width));
  const bottom = Math.min(page.height, Math.ceil(region.y + region.height));
  if (right <= left || bottom <= top) return null;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

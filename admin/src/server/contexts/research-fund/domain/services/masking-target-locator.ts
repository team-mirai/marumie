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
    spans = [...spans, ...findWrappedSpans(lines, needle)];
    let isCovered = true;
    if (spans.length === 0 && hinted !== null) {
      const { chars } = lines[hinted];
      if (chars.length > 0) spans = [chars];
      isCovered = !endsWithWrappedHead(lines[hinted], needle);
    }
    if (spans.length === 0) {
      unresolved.push(target);
      continue;
    }
    const covers = spans.map((span) => coverSpan(span, page));
    const located = covers.flatMap((cover) =>
      cover.regions.map((region) => ({ ...region, label: target.label })),
    );
    if (located.length === 0 || !isCovered || covers.some((cover) => cover.isTrimmed))
      unresolved.push(target);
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
  const { regions, isTrimmed } = coverSpan(span, page);
  return isTrimmed ? [] : regions.map((region) => ({ ...region, label: target.label }));
}

function selectOccurrence(
  spans: TextChar[][],
  { lineIndex, occurrence }: MaskingOccurrenceTarget,
): TextChar[] | null {
  const countedWithinLine = lineIndex !== null && occurrence !== null;
  if (spans.length > 1 && !countedWithinLine) return null;
  return spans[(occurrence ?? 1) - 1] ?? null;
}

interface SpanCover {
  regions: MaskingRegion[];
  isTrimmed: boolean;
}

function coverSpan(span: TextChar[], page: { width: number; height: number }): SpanCover {
  const chars = span.filter(
    (char) => char.text.trim() !== "" && (char.box.width > 0 || char.box.height > 0),
  );
  const size = typicalCharSize(chars);
  const { boxes, isTrimmed } = trimOversizedBoxes(
    chars.map((char) => char.box),
    size,
  );
  const regions = groupAdjacentBoxes(boxes, size).flatMap((box) => {
    const region = clip(pad(box), page);
    return region === null ? [] : [region];
  });
  return { regions, isTrimmed };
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
  const continuations = new Map<string, TextChar[][]>();

  const findContinuation = (index: number, rest: string): TextChar[][] => {
    const key = `${index}:${rest.length}`;
    const known = continuations.get(key);
    if (known !== undefined) return known;
    const line = lines[index];
    const whole =
      line === undefined ? [] : findSpans(line, rest).filter((span) => startsWord(line, span));
    const found = whole.length > 0 ? whole : findFromHead(index, rest, true);
    continuations.set(key, found);
    return found;
  };

  const findFromHead = (index: number, value: string, isContinued: boolean): TextChar[][] => {
    const line = lines[index];
    if (line === undefined) return [];
    for (const head of wrappedHeads(value)) {
      const heads = findSpans(line, head).filter(
        (span) => (!isContinued || startsWord(line, span)) && endsWord(line, span),
      );
      if (heads.length === 0) continue;
      const tails = findContinuation(index + 1, value.slice(head.length));
      if (tails.length > 0) return [...heads, ...tails];
    }
    return [];
  };

  return lines.flatMap((_, index) => findFromHead(index, needle, false));
}

function wrappedHeads(needle: string): string[] {
  return Array.from(needle.matchAll(/-(?=.)/g), (match) => needle.slice(0, match.index + 1));
}

function endsWithWrappedHead(line: NormalizedLine, needle: string): boolean {
  return wrappedHeads(needle).some((head) => line.normalized.endsWith(head));
}

function startsWord(line: NormalizedLine, span: TextChar[]): boolean {
  const previous = line.chars[line.chars.indexOf(span[0]) - 1];
  return previous === undefined || previous.text.trim() === "";
}

function endsWord(line: NormalizedLine, span: TextChar[]): boolean {
  const next = line.chars[line.chars.indexOf(span[span.length - 1]) + 1];
  return next === undefined || next.text.trim() === "";
}

function trimOversizedBoxes(
  boxes: MaskingRegion[],
  size: number,
): { boxes: MaskingRegion[]; isTrimmed: boolean } {
  const limit = size * OVERSIZED_CHAR_RATIO;
  const isOversized = (box: MaskingRegion) => box.width > limit && box.height > limit;
  const trimmed = boxes.flatMap((box, index) => {
    if (!isOversized(box)) return [box];
    const neighbor =
      boxes
        .slice(0, index)
        .filter((other) => !isOversized(other))
        .at(-1) ?? boxes.slice(index + 1).find((other) => !isOversized(other));
    const kept = neighbor === undefined ? null : intersect(box, expand(neighbor, size));
    return kept === null ? [] : [kept];
  });
  return { boxes: trimmed, isTrimmed: boxes.some(isOversized) };
}

function typicalCharSize(chars: TextChar[]): number {
  const wordChars = chars.filter((char) => /[\p{L}\p{N}]/u.test(char.text));
  return medianSize((wordChars.length > 0 ? wordChars : chars).map((char) => char.box));
}

function groupAdjacentBoxes(boxes: MaskingRegion[], size: number): MaskingRegion[] {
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

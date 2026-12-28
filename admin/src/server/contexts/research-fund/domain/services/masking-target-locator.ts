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
    if (spans.length === 0 && hinted !== null) {
      const chars = text.lines[hinted].chars;
      if (chars.length > 0) spans = [chars];
    }
    if (spans.length === 0) {
      unresolved.push(target);
      continue;
    }
    const located = spans.flatMap((span) => {
      const region = regionOf(span, page);
      return region === null ? [] : [{ ...region, label: target.label }];
    });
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
): LabeledMaskingRegion | null {
  const needle = normalizeForMatching(target.text);
  if (needle === "") return null;
  const lines = target.lineIndex === null ? text.lines : [text.lines[target.lineIndex]];
  const spans = lines.flatMap((line) =>
    line === undefined ? [] : findSpans(normalizeLine(line.chars), needle),
  );
  const span = selectOccurrence(spans, target);
  const region = span === null ? null : regionOf(span, page);
  return region === null ? null : { ...region, label: target.label };
}

function selectOccurrence(
  spans: TextChar[][],
  { lineIndex, occurrence }: MaskingOccurrenceTarget,
): TextChar[] | null {
  const countedWithinLine = lineIndex !== null && occurrence !== null;
  if (spans.length > 1 && !countedWithinLine) return null;
  return spans[(occurrence ?? 1) - 1] ?? null;
}

function regionOf(span: TextChar[], page: { width: number; height: number }): MaskingRegion | null {
  const box = boundingBox(span);
  return box === null ? null : clip(pad(box), page);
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

function boundingBox(span: TextChar[]): MaskingRegion | null {
  const chars = span.filter(
    (char) => char.text.trim() !== "" && (char.box.width > 0 || char.box.height > 0),
  );
  if (chars.length === 0) return null;
  const left = Math.min(...chars.map((char) => char.box.x));
  const top = Math.min(...chars.map((char) => char.box.y));
  const right = Math.max(...chars.map((char) => char.box.x + char.box.width));
  const bottom = Math.max(...chars.map((char) => char.box.y + char.box.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function pad(region: MaskingRegion): MaskingRegion {
  const padding = region.height * PADDING_RATIO;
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

import type { MaskingLabel } from "@/server/contexts/research-fund/domain/models/masking-label";
import type {
  LabeledMaskingRegion,
  MaskingRegion,
} from "@/server/contexts/research-fund/domain/models/masking-region";
import type { PageText, TextChar } from "@/server/contexts/research-fund/domain/models/page-text";

/**
 * LLM が答えた、塗る文字列（#2234）。座標は持たず、読み取った文字のどこを塗るかだけを表す。
 * lineIndex は読み取った行の番号（0 始まり）。読み取った行に無い文字列を塗るよう答えたときは null
 */
export interface MaskingTarget {
  lineIndex: number | null;
  text: string;
  /** 塗った箇所に表示する種類の名前（#2236） */
  label: MaskingLabel;
  /**
   * lineIndex の行を normalizeForMatching でそろえた文字列の中で、text が始まる位置。
   * 規則（#2235）が選んだ箇所だけを塗るために持つ（同じ行の同じ文字列、たとえば残高の数字を巻き込まない）。
   * 無ければ（LLM の答えなど）、行の中で一致する全ての箇所を塗る
   */
  start?: number;
}

/** 塗る文字列を、ページ画像上の矩形に直した結果 */
interface LocatedMaskingTargets {
  /** 塗る矩形と、そこに表示する種類の名前（矩形はページ内に収めてある） */
  regions: LabeledMaskingRegion[];
  /**
   * 読み取った文字のどこにも見つからず、位置を決められなかった文字列。
   * 塗らずに済ませると漏れるので、呼び出し側が別の方法で塗る
   */
  unresolved: MaskingTarget[];
}

/**
 * 文字の矩形の四辺に足す余白（行の高さに対する割合）。
 * OCR の文字の区切りは推定なので、値の端の文字が塗り残らないよう少し広げる
 */
const PADDING_RATIO = 0.2;

/** 一致を探すときにそろえる、ダッシュの類の文字 */
export const DASHES = /[‐‑‒–—―−]/g;

/**
 * 塗る文字列を、読み取った文字の位置から矩形に直す（#2234）。
 * 塗るのは一致した文字の範囲だけで、同じ行の見出しや金額は塗らない。
 *
 * 1. LLM が示した行で文字列を探す（全角・半角、空白の有無、大文字・小文字の違いは無視する）
 * 2. 見つからなければ全ての行で探す（LLM が行を取り違えても、文字列が合っていればその位置を塗る）
 * 3. それでも見つからなければ、漏らさない側に倒して LLM が示した行を丸ごと塗る
 * 4. 示した行も無ければ unresolved として返す
 *
 * LLM と規則（#2235）が同じ文字列を選ぶと同じ矩形になるので、同じ矩形は 1 つにまとめる（塗った箇所の数を水増ししない）。
 * まとめた矩形に表示する種類の名前は、先に選ばれた方のもの。
 */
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
      const box = boundingBox(span);
      const region = box === null ? null : clip(pad(box), page);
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

function sameRegion(a: MaskingRegion, b: MaskingRegion): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

/**
 * 一致を探すために正規化した行。
 * normalized の各文字（UTF-16 の単位）が、元の何文字目から何文字目までから来たかを firsts / lasts に持つ
 */
interface NormalizedLine {
  chars: TextChar[];
  normalized: string;
  firsts: number[];
  lasts: number[];
}

/**
 * 文字ごとに正規化して行を作る。半角カナの濁点・半濁点のように前の文字と合わせて 1 文字になる記号は、
 * 行全体を正規化したとき（LLM や規則が見る行）と同じになるよう、前の文字と合わせる
 */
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

/** 一致を探すときのそろえ方（全角・半角、ダッシュの種類、空白の有無、大文字・小文字の違いを無視する） */
export function normalizeForMatching(value: string): string {
  return value.normalize("NFKC").replace(DASHES, "-").replace(/\s/g, "").toUpperCase();
}

/**
 * 示した行で needle を探す。位置（start）を持ち、そこに needle があればその箇所だけを返す。
 * 位置が無いか合わなければ、行の中で一致する全ての箇所を返す（漏らさない側に倒す）
 */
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

/** 行の中で needle に一致する範囲の文字を、一致するたびに返す */
function findSpans(line: NormalizedLine, needle: string): TextChar[][] {
  const spans: TextChar[][] = [];
  let from = line.normalized.indexOf(needle);
  while (from !== -1) {
    spans.push(spanAt(line, from, needle.length));
    from = line.normalized.indexOf(needle, from + needle.length);
  }
  return spans;
}

/**
 * 文字の範囲を囲む矩形。空白と大きさの無い文字（PDF で補われた空白など）は位置を持たないので除く
 */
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

/** 整数の画素に広げ、ページ内に収める。幅か高さが無くなるものは null */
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

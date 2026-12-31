import {
  type MaskingLabel,
  MaskingLabelPolicy,
} from "@/server/contexts/research-fund/domain/models/masking-label";
import {
  type PageText,
  PageTextPolicy,
} from "@/server/contexts/research-fund/domain/models/page-text";
import {
  DOLLAR_UNIT,
  YEN_UNIT,
} from "@/server/contexts/research-fund/domain/services/currency-unit";
import {
  DASHES,
  type MaskingTarget,
  normalizeForMatching,
} from "@/server/contexts/research-fund/domain/services/masking-target-locator";

const MIN_REPEATED_NUMBER_LENGTH = 6;

const NUMBER_TEXT = /^[0-9A-Za-z*●/._\-\s]+$/;
const HIDDEN_DIGITS = /[*●]/g;
const HIDDEN_CARD_DIGITS = /[*●]|X{2,}/gi;
const CONNECTORS = /^[-_\s]+|[-_\s]+$/g;
const TOKEN_CHAR = /[0-9A-Za-z*●_-]/;

const NUMBER_START = "(?<![0-9A-Za-z,.-]|[0-9A-Za-z]_)";
const NUMBER_END = "(?![0-9A-Za-z]|[-_][0-9A-Za-z])";
const PHONE_DIGITS = "[0-9](?:[()\\s-]*[0-9]){8,11}(?![0-9])";

const PROTECTED_PATTERNS = [
  "[¥\\\\$€£]\\s*-?[0-9][0-9,]*(?:\\.[0-9]+)?",
  `${NUMBER_START}[0-9][0-9,]*(?:\\.[0-9]+)?\\s*(?:${YEN_UNIT}|${DOLLAR_UNIT}|JPY|USD)`,
  "(?:合計|小計|総額|金額|残高|料金|運賃|代金|税|TOTAL|AMOUNT)[\\s:()込抜]*[0-9][0-9,]*(?![0-9A-Za-z-])",
  `${NUMBER_START}(?:19|20)[0-9]{2}\\s?[-/.年]\\s?[0-9]{1,2}\\s?[-/.月]\\s?[0-9]{1,2}${NUMBER_END}`,
  `${NUMBER_START}[0-9]{1,2}[-/.][0-9]{1,2}[-/.](?:19|20)[0-9]{2}${NUMBER_END}`,
  `${NUMBER_START}(?:19|20)[0-9]{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12][0-9]|3[01])${NUMBER_END}`,
  `${NUMBER_START}(?=(?:[0-9]-?){10,11}${NUMBER_END})0[1-9][0-9]{0,3}-[0-9]{1,4}-[0-9]{3,4}`,
  `(?:(?<![A-Za-z])(?:TEL|FAX)|電話(?:番号)?|携帯(?:番号)?|フリーダイヤル)[\\s:.(]*\\+?${PHONE_DIGITS}`,
  `\\+${PHONE_DIGITS}`,
  "(?:〒|郵便番号)[\\s:(]*[0-9]{3}-?[0-9]{4}(?![0-9])",
  "(?<![0-9A-Za-z])T\\s*[0-9](?:[\\s-]*[0-9]){12}(?![0-9A-Za-z])",
  "(?:登録番号|法人番号)[\\s:(]*T?\\s*[0-9](?:[\\s-]*[0-9]){12}(?![0-9])",
].map((source) => new RegExp(source, "gi"));

interface HiddenNumber {
  pattern: RegExp;
  label: MaskingLabel;
}

interface Range {
  start: number;
  end: number;
}

export function findRepeatedNumberTargets(
  text: PageText,
  hidden: readonly MaskingTarget[],
): MaskingTarget[] {
  const numbers = hiddenNumbers(hidden);
  if (numbers.length === 0) return [];
  return text.lines.flatMap((textLine, lineIndex) => {
    const line = normalize(PageTextPolicy.lineText(textLine));
    const found = new Map<number, MaskingTarget>();
    let protectedRanges: Range[] | null = null;
    for (const { pattern, label } of numbers) {
      for (const match of line.matchAll(pattern)) {
        const range = expandToToken(line, match.index, match.index + match[0].length);
        protectedRanges ??= findProtectedRanges(line);
        if (protectedRanges.some((other) => overlaps(range, other))) continue;
        const start = normalizeForMatching(line.slice(0, range.start)).length;
        const value = line.slice(range.start, range.end);
        const known = found.get(start);
        if (known !== undefined && known.text.length >= value.length) continue;
        found.set(start, { lineIndex, start, text: value, label });
      }
    }
    return [...found.values()];
  });
}

function hiddenNumbers(hidden: readonly MaskingTarget[]): HiddenNumber[] {
  const numbers = new Map<string, HiddenNumber>();
  for (const { text, label } of hidden) {
    if (!MaskingLabelPolicy.isIdentifierNumber(label)) continue;
    const value = normalize(text).replace(CONNECTORS, "");
    if (!NUMBER_TEXT.test(value)) continue;
    const hiddenDigits = label === "カード番号" ? HIDDEN_CARD_DIGITS : HIDDEN_DIGITS;
    const known = value.replace(hiddenDigits, "").replace(/[^0-9A-Za-z]/g, "");
    if (known.length < MIN_REPEATED_NUMBER_LENGTH) continue;
    const source = numberPattern(value);
    const flags = /[0-9]/.test(value) ? "gi" : "g";
    if (!numbers.has(source)) numbers.set(source, { pattern: new RegExp(source, flags), label });
  }
  return [...numbers.values()];
}

function numberPattern(value: string): string {
  return value
    .split(/[-_\s]+/)
    .filter((part) => part !== "")
    .map((part) =>
      Array.from(part, (char) => char.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&")).join("[-_]*"),
    )
    .join("[-_\\s]*");
}

function normalize(value: string): string {
  return value.normalize("NFKC").replace(DASHES, "-");
}

function expandToToken(line: string, from: number, to: number): Range {
  let start = from;
  let end = to;
  while (start > 0 && TOKEN_CHAR.test(line[start - 1])) start -= 1;
  while (end < line.length && TOKEN_CHAR.test(line[end])) end += 1;
  while (start < from && /[-_]/.test(line[start])) start += 1;
  while (end > to && /[-_]/.test(line[end - 1])) end -= 1;
  return { start, end };
}

function findProtectedRanges(line: string): Range[] {
  return PROTECTED_PATTERNS.flatMap((pattern) =>
    Array.from(line.matchAll(pattern), (match) => ({
      start: match.index,
      end: match.index + match[0].length,
    })),
  );
}

function overlaps(a: Range, b: Range): boolean {
  return a.start < b.end && b.start < a.end;
}

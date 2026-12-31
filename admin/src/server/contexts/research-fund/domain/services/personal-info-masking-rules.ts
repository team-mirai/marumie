import {
  DOCUMENT_NUMBER_HEADINGS,
  type MaskingLabel,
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

export function findRuleMaskingTargets(text: PageText): MaskingTarget[] {
  const lines = text.lines.map((line) => normalizeLine(PageTextPolicy.lineText(line)));
  const targets: MaskingTarget[] = [];
  const seen = new Set<string>();
  const add = (lineIndex: number, found: Found, label: MaskingLabel) => {
    const trimmed = found.value.trim();
    if (trimmed === "") return;
    const index = found.index + (found.value.length - found.value.trimStart().length);
    const start =
      found.index < 0 ? undefined : normalizeForMatching(lines[lineIndex].slice(0, index)).length;
    const key = `${lineIndex}\u0000${start}\u0000${trimmed}`;
    if (seen.has(key)) return;
    seen.add(key);
    targets.push({ lineIndex, text: trimmed, label, ...(start === undefined ? {} : { start }) });
  };

  lines.forEach((line, lineIndex) => {
    for (const rule of SHAPE_RULES)
      for (const found of rule.find(line)) add(lineIndex, found, rule.label);
    for (const rule of HEADING_RULES)
      for (const found of findHeadingValues(lines, lineIndex, rule))
        add(found.lineIndex, found, rule.label);
  });
  return targets;
}

// why: NFKC は「№」を「No」に変え、続く番号の英字と見分けられなくする。文字の位置がずれないよう、同じ 2 文字の「N°」にしておく
function normalizeLine(line: string): string {
  return line.replace(/№/g, "N°").normalize("NFKC").replace(DASHES, "-");
}

interface Found {
  value: string;
  index: number;
}

interface ShapeRule {
  label: MaskingLabel;
  find: (line: string) => Found[];
}

// why: 正規表現は一致しないと次の文字から探し直すので、英数字の続きの途中から始めさせないと、長い英数字の行で時間が二乗にかかる
const EMAIL =
  /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+\s?@\s?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

const MOBILE = /(?<![0-9])0[789]0[-\s]?[0-9]{4}[-\s]?[0-9]{4}(?![0-9])/g;

const SHAPE_RULES: ShapeRule[] = [
  { label: "メールアドレス", find: (line) => matches(line, EMAIL) },
  { label: "電話番号", find: (line) => matches(line, MOBILE) },
];

function matches(line: string, pattern: RegExp): Found[] {
  return Array.from(line.matchAll(pattern), (match) => ({ value: match[0], index: match.index }));
}

type HeadingValue = "code" | "number" | "name" | "account";

interface HeadingRule {
  label: MaskingLabel;
  heading: RegExp;
  value: HeadingValue;
}

function heading(source: string): RegExp {
  return new RegExp(`(?<![A-Za-z](?=[A-Za-z]))(?:${source})(?!(?<=[A-Za-z])[A-Za-z])`, "gi");
}

const HEADING_RULES: HeadingRule[] = [
  { label: "予約番号", heading: heading("予約番号"), value: "code" },
  { label: "照会番号", heading: heading("照会番号"), value: "code" },
  { label: "航空券番号", heading: heading("航空券番号"), value: "code" },
  { label: "予約注文番号", heading: heading("予約注文番号"), value: "code" },
  { label: "予約番号", heading: heading("RESERVATION\\s*CODE"), value: "code" },
  { label: "お客様番号", heading: heading("お客(?:様|さま)(?:番号|N[O°]\\.?)"), value: "code" },
  { label: "会員番号", heading: heading("会員(?:番号|N[O°]\\.?)"), value: "code" },
  { label: "契約番号", heading: heading("AGREEMENT\\s*(?:N[O°]\\.?|NUMBER)"), value: "code" },
  {
    label: "シリアル番号",
    heading: heading("SERIAL(?:\\s*(?:N[O°]\\.?|NUMBER))?|S/N|シリアル(?:番号|N[O°]\\.?)?"),
    value: "code",
  },
  { label: "カード番号", heading: heading("カード番号"), value: "code" },
  { label: "カード名義", heading: heading("カード名義人?|会員名(?:義人?)?"), value: "name" },
  { label: "口座番号", heading: heading("口座番号"), value: "account" },
  ...DOCUMENT_NUMBER_HEADINGS.map(
    ({ label, heading: source }): HeadingRule => ({
      label,
      heading: heading(source),
      value: "number",
    }),
  ),
];

const SEPARATOR = /^[\s:：#.=】」)\]]*/;
const NUMBER_SEPARATOR =
  /^[\s:#.=】」)\]([「【]*(?:(?:NO(?:\.|(?=[\s:#0-9]))|N°\.?)[\s:#.=】」)\]([「【]*)?/i;
const REGISTRATION_NUMBER = /^T\s*[0-9](?:[\s-]*[0-9]){12}(?![0-9A-Za-z])/;
const LEADING_DATE =
  /^(?:[0-9]{4}[/.][0-9]{1,2}[/.][0-9]{1,2}|(?:19|20)[0-9]{2}-(?:0?[1-9]|1[0-2])-(?:0?[1-9]|[12][0-9]|3[01])|[0-9]{1,2}\/[0-9]{1,2}\/[0-9]{4})(?![0-9A-Za-z-])/;
const TRAILING_DATE_OR_PHONE =
  /\s+(?:[0-9]{4}-[0-9]{1,2}-[0-9]{1,2}|0[0-9]{1,4}-[0-9]{1,4}-[0-9]{3,4})(?![0-9-]).*$/;
const TRAILING_AMOUNT = new RegExp(
  `(?:^|\\s)[0-9][0-9,.]*\\s+(?:${YEN_UNIT}|${DOLLAR_UNIT}|(?:JPY|USD)(?![A-Za-z]|\\s*[0-9])).*$`,
);
const WORD_BEFORE_NUMBER = /^(?![A-Z]{1,3}\s|[A-Z]+\s+[0-9]{4})[A-Za-z]+\s/;
const DESCRIPTION_BEFORE_NUMBER = /^(?:PAGE|DATE|TOTAL|SUBTOTAL|AMOUNT|TAX|TEL|FAX|PHONE)\s/i;
const UPS_TRACKING_NUMBER = /^1Z(?:\s?[0-9A-Z]){16}(?![0-9A-Z])/i;
const NOT_NUMBER_SUFFIX = new RegExp(`^(?:[年月日桁]|${YEN_UNIT}|[,:.][0-9])`);
const DIGIT_GROUP_END = "(?=\\s|$|[、。])";
const CODE_VALUE = new RegExp(
  `^[0-9A-Za-z*●][0-9A-Za-z\\-_/*●]*(?:\\s{1,2}[0-9*X●][0-9*X●-]*${DIGIT_GROUP_END})*`,
);
const NOT_CODE_SUFFIX = /^[年月日円]/;
const CODE_MIN_LENGTH = 4;
const LATIN_NAME = /^[A-Z][A-Za-z.'-]*(?:\s[A-Z][A-Za-z.'-]*){0,3}/;
const JAPANESE_NAME =
  /^[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}ー々]{1,10}(?:\s[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}ー々]{1,10})?/u;
const ACCOUNT_VALUE = new RegExp(
  `^(?:\\(?(?:普通|当座|貯蓄)(?:預金)?\\)?\\s*)?([0-9][0-9-]*(?:\\s{1,2}[0-9][0-9-]*${DIGIT_GROUP_END})*)`,
);

function findHeadingValues(
  lines: string[],
  lineIndex: number,
  rule: HeadingRule,
): (Found & { lineIndex: number })[] {
  const line = lines[lineIndex];
  const found: (Found & { lineIndex: number })[] = [];
  const push = (target: number, text: string, rest: string) => {
    const value = extractValue(rest, rule.value);
    if (value === null) return;
    const isPartOfNextLine = target !== lineIndex && value !== rest.trim();
    if (rule.value === "number" && isPartOfNextLine && isShort(value)) return;
    found.push({ lineIndex: target, value, index: text.indexOf(value, text.length - rest.length) });
  };
  for (const match of line.matchAll(rule.heading)) {
    const rest = skipSeparator(line.slice(match.index + match[0].length), rule.value);
    if (rest !== "") {
      push(lineIndex, line, rest);
      continue;
    }
    const next = lines[lineIndex + 1];
    if (next !== undefined) push(lineIndex + 1, next, skipSeparator(next, rule.value));
  }
  return found;
}

function skipSeparator(text: string, kind: HeadingValue): string {
  return text.replace(kind === "number" ? NUMBER_SEPARATOR : SEPARATOR, "");
}

function extractValue(text: string, kind: HeadingValue): string | null {
  const value = cutAtHeading(rawValue(text, kind) ?? "").trim();
  if (value === "") return null;
  if (kind === "name" || kind === "number") return value;
  return isShort(value) ? null : value;
}

function isShort(value: string): boolean {
  return value.replace(/\s/g, "").length < CODE_MIN_LENGTH;
}

function rawValue(text: string, kind: HeadingValue): string | null {
  switch (kind) {
    case "code": {
      const value = CODE_VALUE.exec(text)?.[0] ?? null;
      if (value === null || !(/[0-9]/.test(value) || /^[A-Z]+$/.test(value))) return null;
      if (/^[0-9/._-]+$/.test(value) && NOT_CODE_SUFFIX.test(text.slice(value.length))) return null;
      return value;
    }
    case "number": {
      if (REGISTRATION_NUMBER.test(text) || LEADING_DATE.test(text)) return null;
      const tracking = UPS_TRACKING_NUMBER.exec(text)?.[0];
      if (tracking !== undefined) return tracking;
      const value =
        CODE_VALUE.exec(text.replace(TRAILING_AMOUNT, ""))?.[0].replace(
          TRAILING_DATE_OR_PHONE,
          "",
        ) ?? null;
      if (value === null || !/[0-9]/.test(value)) return null;
      if (WORD_BEFORE_NUMBER.test(value) || DESCRIPTION_BEFORE_NUMBER.test(value)) return null;
      if (/^[0-9/._-]+$/.test(value) && NOT_NUMBER_SUFFIX.test(text.slice(value.length)))
        return null;
      return value;
    }
    case "name": {
      const value = (LATIN_NAME.exec(text) ?? JAPANESE_NAME.exec(text))?.[0] ?? null;
      return value === null ? null : value.replace(/\s*(?:様|殿)$/, "");
    }
    case "account": {
      const match = ACCOUNT_VALUE.exec(text);
      if (match === null || NOT_CODE_SUFFIX.test(text.slice(match[0].length))) return null;
      return match[1];
    }
  }
}

function cutAtHeading(value: string): string {
  let end = value.length;
  for (const rule of HEADING_RULES) {
    for (const match of value.matchAll(rule.heading)) {
      const before = value.slice(0, match.index);
      const after = value.slice(match.index + match[0].length);
      if (CODE_CHAR_BEFORE.test(before) || CODE_CHAR_AFTER.test(after)) continue;
      end = Math.min(end, match.index);
      break;
    }
  }
  return value.slice(0, end);
}

const CODE_CHAR_BEFORE = /[0-9A-Za-z\-_/*]$/;
const CODE_CHAR_AFTER = /^[0-9A-Za-z\-_/*]/;

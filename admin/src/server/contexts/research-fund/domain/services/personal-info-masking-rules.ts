import type { MaskingLabel } from "@/server/contexts/research-fund/domain/models/masking-label";
import {
  type PageText,
  PageTextPolicy,
} from "@/server/contexts/research-fund/domain/models/page-text";
import {
  DASHES,
  type MaskingTarget,
  normalizeForMatching,
} from "@/server/contexts/research-fund/domain/services/masking-target-locator";

/**
 * 書類に書かれた言葉から誰でも分かる個人情報を、LLM の判断に任せず規則で選ぶ（#2235）。
 * 同じ種類の番号が書類によって塗られたり見えたりしないよう、ここで選んだものは LLM の答えに関わらず塗る。
 *
 * - メールアドレス（@ の後ろにドメインが続くもの）
 * - 携帯電話の番号（070・080・090 で始まる 11 桁。区切りはハイフンか空白か無し）
 * - 決まった見出し（予約番号・お客様番号・カード番号・口座番号など）に続く値。見出しの文字は塗らない
 *
 * 数字の並び方だけからカード番号などを推し量ることはしない（判断の理由を説明できなくなるため）。
 * それ以外の個人情報は LLM が選ぶ。口座の残高はどの規則でも選ばない。
 * 返す文字列は読み取った行（NFKC で正規化したもの）の一部なので、locateMaskingTargets で必ず位置が決まる。
 * 選んだ箇所の位置（start）も返し、同じ行にある同じ文字列（残高の数字など）は塗らない。
 */
export function findRuleMaskingTargets(text: PageText): MaskingTarget[] {
  const lines = text.lines.map((line) =>
    PageTextPolicy.lineText(line).normalize("NFKC").replace(DASHES, "-"),
  );
  const targets: MaskingTarget[] = [];
  const seen = new Set<string>();
  const add = (lineIndex: number, found: Found, label: MaskingLabel) => {
    const trimmed = found.value.trim();
    if (trimmed === "") return;
    const index = found.index + (found.value.length - found.value.trimStart().length);
    // 位置が分からなければ（起きない想定）、位置を持たせず行の中の一致する箇所を全て塗る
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

/** 規則が選んだ値と、行の中で値が始まる位置 */
interface Found {
  value: string;
  index: number;
}

// ─── 形で決まるもの ─────────────────────────────────────────

interface ShapeRule {
  label: MaskingLabel;
  find: (line: string) => Found[];
}

/** local part は英数字の続きの先頭からだけ探す（途中から探し直すと、長い英数字の行で時間が二乗にかかる） */
const EMAIL =
  /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+\s?@\s?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

/** 携帯電話の番号。070・080・090 で始まる 11 桁で、区切りはハイフンか空白か無し */
const MOBILE = /(?<![0-9])0[789]0[-\s]?[0-9]{4}[-\s]?[0-9]{4}(?![0-9])/g;

const SHAPE_RULES: ShapeRule[] = [
  { label: "メールアドレス", find: (line) => matches(line, EMAIL) },
  { label: "電話番号", find: (line) => matches(line, MOBILE) },
];

function matches(line: string, pattern: RegExp): Found[] {
  return Array.from(line.matchAll(pattern), (match) => ({ value: match[0], index: match.index }));
}

// ─── 見出しで決まるもの ─────────────────────────────────────

/**
 * 見出しに続く値の形。
 * code は英数字の番号（空白で区切られた数字の続きを含む）、name は氏名、account は口座番号（「普通」などの種別は塗らない）
 */
type HeadingValue = "code" | "name" | "account";

interface HeadingRule {
  label: MaskingLabel;
  heading: RegExp;
  value: HeadingValue;
}

function heading(source: string): RegExp {
  // 英語の見出しが単語の途中で一致しないよう、前後に英字が続くものは除く
  return new RegExp(`(?<![A-Za-z])(?:${source})(?![A-Za-z])`, "gi");
}

const HEADING_RULES: HeadingRule[] = [
  { label: "予約番号", heading: heading("予約番号"), value: "code" },
  { label: "照会番号", heading: heading("照会番号"), value: "code" },
  { label: "航空券番号", heading: heading("航空券番号"), value: "code" },
  { label: "予約注文番号", heading: heading("予約注文番号"), value: "code" },
  { label: "予約番号", heading: heading("RESERVATION\\s*CODE"), value: "code" },
  { label: "お客様番号", heading: heading("お客(?:様|さま)(?:番号|NO\\.?)"), value: "code" },
  { label: "会員番号", heading: heading("会員(?:番号|NO\\.?)"), value: "code" },
  { label: "契約番号", heading: heading("AGREEMENT\\s*(?:NO\\.?|NUMBER)"), value: "code" },
  {
    label: "シリアル番号",
    heading: heading("SERIAL(?:\\s*(?:NO\\.?|NUMBER))?|S/N|シリアル(?:番号|NO\\.?)?"),
    value: "code",
  },
  { label: "カード番号", heading: heading("カード番号"), value: "code" },
  { label: "カード名義", heading: heading("カード名義人?|会員名(?:義人?)?"), value: "name" },
  { label: "口座番号", heading: heading("口座番号"), value: "account" },
];

/** 見出しと値の間に置かれる区切り */
const SEPARATOR = /^[\s:：#.=】」)\]]*/;
/**
 * 空白で区切られた数字の続きの終わり。空白・行末・「、」「。」で終わるものだけを続きに含める。
 * 円などの単位やカンマが続く数字（「1234円」「567,890円」）は金額なので含めない
 */
const DIGIT_GROUP_END = "(?=\\s|$|[、。])";
/**
 * 英数字の番号。空白で区切られた数字の続き（「12 3456 7890」など）も値に含める。
 * 一部を *・X・● で伏せた番号（「**** **** **** 1234」「XXXX XXXX XXXX 1234」）も値とする
 */
const CODE_VALUE = new RegExp(
  `^[0-9A-Za-z*●][0-9A-Za-z\\-_/*●]*(?:\\s{1,2}[0-9*X●][0-9*X●-]*${DIGIT_GROUP_END})*`,
);
/** 数字と区切りだけの値のすぐ後に続いていたら、番号ではなく日付・金額の数字（「2024年3月」「2024/03/01日付」「1234円」） */
const NOT_CODE_SUFFIX = /^[年月日円]/;
/** 番号と言える値の最短の長さ。短い値は同じ行の金額などに一致して塗りすぎる */
const CODE_MIN_LENGTH = 4;
const LATIN_NAME = /^[A-Z][A-Za-z.'-]*(?:\s[A-Z][A-Za-z.'-]*){0,3}/;
const JAPANESE_NAME =
  /^[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}ー々]{1,10}(?:\s[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}ー々]{1,10})?/u;
/** 口座番号。空白で区切られた数字の続き（「123 4567」など）も値に含める */
const ACCOUNT_VALUE = new RegExp(
  `^(?:\\(?(?:普通|当座|貯蓄)(?:預金)?\\)?\\s*)?([0-9][0-9-]*(?:\\s{1,2}[0-9][0-9-]*${DIGIT_GROUP_END})*)`,
);

/**
 * 見出しに続く値。見出しが行末にあって値が無ければ、次の行の先頭の値を見る
 * （見出しと値が別の行に読み取られることがあるため）
 */
function findHeadingValues(
  lines: string[],
  lineIndex: number,
  rule: HeadingRule,
): (Found & { lineIndex: number })[] {
  const line = lines[lineIndex];
  const found: (Found & { lineIndex: number })[] = [];
  // 値は区切りを除いた残り（rest）の先頭から取るので、行の中の位置は rest が始まる位置から探せば決まる
  const push = (target: number, text: string, rest: string) => {
    const value = extractValue(rest, rule.value);
    if (value === null) return;
    found.push({ lineIndex: target, value, index: text.indexOf(value, text.length - rest.length) });
  };
  for (const match of line.matchAll(rule.heading)) {
    const rest = skipSeparator(line.slice(match.index + match[0].length));
    if (rest !== "") {
      push(lineIndex, line, rest);
      continue;
    }
    const next = lines[lineIndex + 1];
    if (next !== undefined) push(lineIndex + 1, next, skipSeparator(next));
  }
  return found;
}

function skipSeparator(text: string): string {
  return text.replace(SEPARATOR, "");
}

function extractValue(text: string, kind: HeadingValue): string | null {
  const value = cutAtHeading(rawValue(text, kind) ?? "").trim();
  if (value === "") return null;
  if (kind === "name") return value;
  return value.replace(/\s/g, "").length >= CODE_MIN_LENGTH ? value : null;
}

function rawValue(text: string, kind: HeadingValue): string | null {
  switch (kind) {
    case "code": {
      const value = CODE_VALUE.exec(text)?.[0] ?? null;
      // 番号は数字を含むか、英大文字だけの予約コード（「ABCDEF」など）。英単語を巻き込まない
      if (value === null || !(/[0-9]/.test(value) || /^[A-Z]+$/.test(value))) return null;
      if (/^[0-9/._-]+$/.test(value) && NOT_CODE_SUFFIX.test(text.slice(value.length))) return null;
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

/**
 * 値の途中から別の見出しが始まっていたら、そこまでで切る（次の見出しを塗らない）。
 * 値の先頭から別の見出しが始まっていれば、値は無い（見出しを名義などとして塗らない）。
 * 番号の一部になっている見出しの文字（「SERIAL-1234」「1234-SERIAL-5678」の SERIAL）は見出しとしない
 */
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

/** 見出しの文字の前後にこれが続いていたら、見出しではなく番号の一部 */
const CODE_CHAR_BEFORE = /[0-9A-Za-z\-_/*]$/;
const CODE_CHAR_AFTER = /^[0-9A-Za-z\-_/*]/;

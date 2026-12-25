import {
  type PageText,
  PageTextPolicy,
} from "@/server/contexts/research-fund/domain/models/page-text";
import {
  DASHES,
  type MaskingTarget,
} from "@/server/contexts/research-fund/domain/services/masking-target-locator";

/**
 * 形や見出しで決まる個人情報を、LLM の判断に任せず規則で選ぶ（#2235）。
 * 同じ種類の番号が書類によって塗られたり見えたりしないよう、ここで選んだものは LLM の答えに関わらず塗る。
 *
 * - メールアドレス
 * - 携帯電話の番号（070・080・090 で始まるもの。区切り文字の有無を問わない）
 * - カード番号の形をした文字列（一部が * や X で伏せられた形、末尾 4 桁だけを示す形を含む）
 * - 決まった見出し（予約番号・お客様番号・口座番号など）に続く値。見出しの文字は塗らない
 *
 * 発行元のインボイス登録番号（T と 13 桁の数字）と口座の残高は、どの規則でも選ばない。
 * 返す文字列は読み取った行（NFKC で正規化したもの）の一部なので、locateMaskingTargets で必ず位置が決まる。
 */
export function findRuleMaskingTargets(text: PageText): MaskingTarget[] {
  const lines = text.lines.map((line) =>
    PageTextPolicy.lineText(line).normalize("NFKC").replace(DASHES, "-"),
  );
  const targets: MaskingTarget[] = [];
  const seen = new Set<string>();
  const add = (lineIndex: number, value: string, label: string) => {
    const trimmed = value.trim();
    const key = `${lineIndex}\u0000${trimmed}`;
    if (trimmed === "" || seen.has(key)) return;
    seen.add(key);
    targets.push({ lineIndex, text: trimmed, label });
  };

  lines.forEach((line, lineIndex) => {
    for (const rule of SHAPE_RULES)
      for (const value of rule.find(line)) add(lineIndex, value, rule.label);
    for (const rule of HEADING_RULES)
      for (const found of findHeadingValues(lines, lineIndex, rule))
        add(found.lineIndex, found.value, rule.label);
  });
  return targets;
}

// ─── 形で決まるもの ─────────────────────────────────────────

interface ShapeRule {
  label: string;
  find: (line: string) => string[];
}

const EMAIL = /[A-Za-z0-9._%+-]+\s?@\s?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

/** 携帯電話の番号。区切りはハイフン・長音記号・括弧・空白のどれでもよく、無くてもよい */
const MOBILE_SEPARATOR = "[-ー()\\s]?";
const MOBILE = new RegExp(
  `(?<![0-9])(?:\\+81\\s?|0)[789]0${MOBILE_SEPARATOR}[0-9]{4}${MOBILE_SEPARATOR}[0-9]{4}(?![0-9])`,
  "g",
);

/** カード番号を伏せるのに使われる文字 */
const CARD_MASK = "*Xx●•";
const CARD_CHAR = `[0-9${CARD_MASK}]`;
/** カード番号の前後に続いていたら、カード番号ではない（T で始まるインボイス登録番号・型番など） */
const CARD_BOUNDARY_BEFORE = `(?<![0-9A-Za-z${CARD_MASK}])`;
const CARD_BOUNDARY_AFTER = `(?![0-9A-Za-z${CARD_MASK}])`;
/** 4 桁ずつ区切った形・アメックスの 4-6-5 の形・区切りの無い形 */
const CARD_NUMBER = new RegExp(
  `${CARD_BOUNDARY_BEFORE}(?:(?:${CARD_CHAR}{4}[\\s-]){3}${CARD_CHAR}{1,7}|${CARD_CHAR}{4}[\\s-]${CARD_CHAR}{6}[\\s-]${CARD_CHAR}{4,5}|${CARD_CHAR}{13,19})${CARD_BOUNDARY_AFTER}`,
  "g",
);
/** 伏せ字に続く末尾 4 桁（「****1234」「XX-1234」など） */
const CARD_LAST_FOUR_MASKED = new RegExp(
  `${CARD_BOUNDARY_BEFORE}[${CARD_MASK}]{2,}[\\s-]?[0-9]{4}(?![0-9])`,
  "g",
);
/** 末尾 4 桁を示す言葉に続く 4 桁（言葉は塗らず、数字だけを塗る） */
const CARD_LAST_FOUR_WORDED =
  /(?:末尾|下4桁|下四桁|下4ケタ|ENDING\s+(?:IN|WITH))\s*[:：]?\s*([0-9]{4})(?![0-9])/gi;

const SHAPE_RULES: ShapeRule[] = [
  { label: "メールアドレス", find: (line) => matches(line, EMAIL) },
  { label: "携帯電話の番号", find: (line) => matches(line, MOBILE) },
  {
    label: "カード番号",
    find: (line) => [
      ...matches(line, CARD_NUMBER).filter(isCardNumberShape),
      ...matches(line, CARD_LAST_FOUR_MASKED),
      ...Array.from(line.matchAll(CARD_LAST_FOUR_WORDED), (match) => match[1]),
    ],
  },
];

/**
 * カード番号の形の候補が、カード番号と言えるか。
 * 伏せ字を含むものは、伏せ字と数字がそれぞれ 4 文字以上あれば塗る（全て伏せられていれば漏れる情報が無い）。
 * 数字だけのものは、14〜19 桁で Luhn のチェックディジットが合うものだけを塗る
 * （13 桁のインボイス登録番号・JAN コードや、伝票番号などの長い数字を巻き込まないため）
 */
function isCardNumberShape(candidate: string): boolean {
  const digits = candidate.replace(/[^0-9]/g, "");
  const masks = candidate.replace(new RegExp(`[^${CARD_MASK}]`, "g"), "").length;
  if (masks > 0) return masks >= 4 && digits.length >= 4;
  return digits.length >= 14 && digits.length <= 19 && passesLuhn(digits);
}

function passesLuhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

function matches(line: string, pattern: RegExp): string[] {
  return Array.from(line.matchAll(pattern), (match) => match[0]);
}

// ─── 見出しで決まるもの ─────────────────────────────────────

/**
 * 見出しに続く値の形。
 * code は英数字の番号（空白で区切られた数字の続きを含む）、name は氏名、account は口座番号（「普通」などの種別は塗らない）
 */
type HeadingValue = "code" | "name" | "account";

interface HeadingRule {
  label: string;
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
/** 英数字の番号。空白で区切られた数字の続き（「12 3456 7890」など）も値に含める */
const CODE_VALUE = /^[0-9A-Za-z][0-9A-Za-z\-_/*]*(?:\s{1,2}[0-9][0-9-]*(?=\s|$))*/;
/** 番号と言える値の最短の長さ。短い値は同じ行の金額などに一致して塗りすぎる */
const CODE_MIN_LENGTH = 4;
const LATIN_NAME = /^[A-Z][A-Za-z.'-]*(?:\s[A-Z][A-Za-z.'-]*){0,3}/;
const JAPANESE_NAME =
  /^[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}ー々]{1,10}(?:\s[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}ー々]{1,10})?/u;
const ACCOUNT_VALUE = /^(?:\(?(?:普通|当座|貯蓄)(?:預金)?\)?\s*)?([0-9][0-9-]*)/;

/**
 * 見出しに続く値。見出しが行末にあって値が無ければ、次の行の先頭の値を見る
 * （見出しと値が別の行に読み取られることがあるため）
 */
function findHeadingValues(
  lines: string[],
  lineIndex: number,
  rule: HeadingRule,
): { lineIndex: number; value: string }[] {
  const line = lines[lineIndex];
  const found: { lineIndex: number; value: string }[] = [];
  for (const match of line.matchAll(rule.heading)) {
    const rest = skipSeparator(line.slice((match.index ?? 0) + match[0].length));
    if (rest !== "") {
      const value = extractValue(rest, rule.value);
      if (value !== null) found.push({ lineIndex, value });
      continue;
    }
    const next = lines[lineIndex + 1];
    if (next === undefined) continue;
    const value = extractValue(skipSeparator(next), rule.value);
    if (value !== null) found.push({ lineIndex: lineIndex + 1, value });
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
      return value;
    }
    case "name": {
      const value = (LATIN_NAME.exec(text) ?? JAPANESE_NAME.exec(text))?.[0] ?? null;
      return value === null ? null : value.replace(/\s*(?:様|殿)$/, "");
    }
    case "account":
      return ACCOUNT_VALUE.exec(text)?.[1] ?? null;
  }
}

/** 値の途中から別の見出しが始まっていたら、そこまでで切る（次の見出しを塗らない） */
function cutAtHeading(value: string): string {
  let end = value.length;
  for (const rule of HEADING_RULES) {
    const index = value.search(rule.heading);
    if (index > 0) end = Math.min(end, index);
  }
  return value.slice(0, end);
}

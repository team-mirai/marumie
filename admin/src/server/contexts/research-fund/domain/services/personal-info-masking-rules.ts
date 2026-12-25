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
 * 選んだ箇所の位置（start）も返し、同じ行にある同じ文字列（残高の数字など）は塗らない。
 */
export function findRuleMaskingTargets(text: PageText): MaskingTarget[] {
  const lines = text.lines.map((line) =>
    PageTextPolicy.lineText(line).normalize("NFKC").replace(DASHES, "-"),
  );
  const targets: MaskingTarget[] = [];
  const seen = new Set<string>();
  const add = (lineIndex: number, found: Found, label: string) => {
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
  label: string;
  find: (line: string) => Found[];
}

/** local part は英数字の続きの先頭からだけ探す（途中から探し直すと、長い英数字の行で時間が二乗にかかる） */
const EMAIL =
  /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+\s?@\s?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

/**
 * 携帯電話の番号。区切りはハイフン・長音記号・括弧・空白のどれでもよく、無くてもよい。
 * 「090 - 1234 - 5678」「(090) 1234-5678」のように、区切り記号の前後に空白があってもよい
 */
const MOBILE_SEPARATOR = "\\s{0,2}[-ー()]?\\s{0,2}";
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
/**
 * 4 桁ずつ区切った形（19 桁の 4-4-4-4-3 を含む）・アメックスの 4-6-5 の形・先頭 6 桁と末尾 4 桁を見せる 6-6-4 の形・区切りの無い形。
 * 長い形を先に書く（同じ位置で複数の形に当てはまるときは、カード番号と言える形のうち先に書いた形を選ぶ）
 */
const CARD_SHAPES = [
  `(?:${CARD_CHAR}{4}[\\s-]){4}${CARD_CHAR}{1,3}`,
  `(?:${CARD_CHAR}{4}[\\s-]){3}${CARD_CHAR}{1,7}`,
  `${CARD_CHAR}{4}[\\s-]${CARD_CHAR}{6}[\\s-]${CARD_CHAR}{4,5}`,
  `${CARD_CHAR}{6}[\\s-]${CARD_CHAR}{6}[\\s-]${CARD_CHAR}{4}`,
  `${CARD_CHAR}{13,19}`,
];
const CARD_NUMBER = new RegExp(
  `${CARD_BOUNDARY_BEFORE}(?:${CARD_SHAPES.join("|")})${CARD_BOUNDARY_AFTER}`,
  "g",
);
/** 候補の開始位置で、形ごとに当てはまるかを調べる（sticky） */
const CARD_SHAPES_AT = CARD_SHAPES.map(
  (shape) => new RegExp(`(?:${shape})${CARD_BOUNDARY_AFTER}`, "y"),
);
/**
 * 区切りの位置が上の形に当てはまらない、一部を伏せたカード番号（「411111-****-**1234」など）。
 * 伏せ字を含むものだけを選ぶ（数字だけのものは、伝票番号などの長い数字と区別できないため）
 */
const CARD_FREE_MASKED = new RegExp(
  `${CARD_BOUNDARY_BEFORE}${CARD_CHAR}{1,8}(?:[\\s-]${CARD_CHAR}{1,8}){1,5}${CARD_BOUNDARY_AFTER}`,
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
      ...findCardNumbers(line),
      ...matches(line, CARD_FREE_MASKED).filter(
        ({ value }) => hasCardMask(value) && isCardNumberShape(value),
      ),
      ...matches(line, CARD_LAST_FOUR_MASKED),
      // 一致の末尾が数字（言葉の後ろ）なので、数字の位置は一致の終わりから数える
      ...Array.from(line.matchAll(CARD_LAST_FOUR_WORDED), (match) => ({
        value: match[1],
        index: match.index + match[0].length - match[1].length,
      })),
    ],
  },
];

/**
 * カード番号の形をした文字列。
 * 長い形の候補がカード番号と言えなくても（「4111 1111 1111 1111 123円」の 19 桁など）、
 * 同じ開始位置の短い形の候補がカード番号と言えれば、そちらを塗る
 */
function findCardNumbers(line: string): Found[] {
  return matches(line, CARD_NUMBER).flatMap((found) => {
    for (const shape of CARD_SHAPES_AT) {
      shape.lastIndex = found.index;
      const value = shape.exec(line)?.[0];
      if (value !== undefined && isCardNumberShape(value)) return [{ value, index: found.index }];
    }
    return [];
  });
}

/**
 * カード番号の形の候補が、カード番号と言えるか。
 * 伏せ字と数字を合わせて 13〜19 文字のものだけを候補とする。
 * 伏せ字を含むものは、伏せ字と数字がそれぞれ 4 文字以上あれば塗る（全て伏せられていれば漏れる情報が無い）。
 * 数字だけのものは、14〜19 桁で Luhn のチェックディジットが合うものだけを塗る
 * （13 桁のインボイス登録番号・JAN コードや、伝票番号などの長い数字を巻き込まないため）
 */
function isCardNumberShape(candidate: string): boolean {
  const digits = candidate.replace(/[^0-9]/g, "");
  const masks = candidate.replace(new RegExp(`[^${CARD_MASK}]`, "g"), "").length;
  if (digits.length + masks < 13 || digits.length + masks > 19) return false;
  if (masks > 0) return masks >= 4 && digits.length >= 4;
  return digits.length >= 14 && digits.length <= 19 && passesLuhn(digits);
}

function hasCardMask(candidate: string): boolean {
  return new RegExp(`[${CARD_MASK}]`).test(candidate);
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
/**
 * 空白で区切られた数字の続きの終わり。空白・行末か、句読点（「1234 567。」）で終わる。
 * 円などの単位や、桁区切りのカンマ（「567,890円」）が続く数字は金額なので続きに含めない。
 * 「、」「。」は桁区切りに使われないので、後ろに数字が続いても（「1234 567。1234円」）続きの終わりとする
 */
const DIGIT_GROUP_END = "(?=\\s|$|[、。]|[,.)](?![0-9]))";
/** 英数字の番号。空白で区切られた数字の続き（「12 3456 7890」など）も値に含める */
const CODE_VALUE = new RegExp(
  `^[0-9A-Za-z][0-9A-Za-z\\-_/*]*(?:\\s{1,2}[0-9][0-9-]*${DIGIT_GROUP_END})*`,
);
/** 数字だけの値のすぐ後に続いていたら、番号ではなく日付・金額の数字（「2024年3月」「1234円」） */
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
      if (/^[0-9]+$/.test(value) && NOT_CODE_SUFFIX.test(text.slice(value.length))) return null;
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

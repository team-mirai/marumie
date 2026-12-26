/**
 * 黒塗りした箇所に表示する、塗った情報の種類の名前（#2236）。
 * 公開用の版を見た人が、黒塗りの下に何があったのかを分かるようにする。種類の名前はここだけで定義する。
 *
 * 公開用の版には、この名前を画像として描く。描くための字形は
 * application/services/masking-label-glyphs.ts に、ここに並ぶ文字の分だけ用意してある。
 * 名前を足したり変えたりしたら、admin で `pnpm generate:masking-label-glyphs` を実行して字形を作り直す
 * （字形の無い文字があるとテストが落ちる）。
 */
export const MASKING_LABELS = [
  "氏名",
  "住所",
  "地名",
  "電話番号",
  "メールアドレス",
  "カード番号",
  "カード名義",
  "口座番号",
  "予約番号",
  "照会番号",
  "航空券番号",
  "予約注文番号",
  "お客様番号",
  "会員番号",
  "契約番号",
  "シリアル番号",
  "ログインID",
  "個人情報",
] as const;

export type MaskingLabel = (typeof MASKING_LABELS)[number];

/** どの種類にも当たらないときに表示する名前 */
const FALLBACK_LABEL: MaskingLabel = "個人情報";

export const MaskingLabelPolicy = {
  /**
   * LLM が答えた塗る理由（「議員の電話番号」など）を、表示する種類の名前に直す。
   * 一覧の名前そのものならそれを、名前を含んでいればそのうち最も長いものを（「予約注文番号」を「予約番号」より優先する）、
   * どれも含まなければ「個人情報」とする
   */
  fromAnswer(answer: string): MaskingLabel {
    const normalized = answer.normalize("NFKC").replace(/\s/g, "").toUpperCase();
    let found: MaskingLabel | null = null;
    for (const label of MASKING_LABELS) {
      if (!normalized.includes(label.toUpperCase())) continue;
      if (found === null || label.length > found.length) found = label;
    }
    return found ?? FALLBACK_LABEL;
  },
};

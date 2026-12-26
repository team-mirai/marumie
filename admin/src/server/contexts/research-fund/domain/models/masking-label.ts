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

const FALLBACK_LABEL: MaskingLabel = "個人情報";

export const MaskingLabelPolicy = {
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

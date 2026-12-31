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
  "書類番号",
  "取引番号",
  "個人情報",
] as const;

export type MaskingLabel = (typeof MASKING_LABELS)[number];

const FALLBACK_LABEL: MaskingLabel = "個人情報";

const IDENTIFIER_NUMBER_LABELS: ReadonlySet<MaskingLabel> = new Set([
  "カード番号",
  "口座番号",
  "予約番号",
  "照会番号",
  "航空券番号",
  "予約注文番号",
  "お客様番号",
  "会員番号",
  "契約番号",
  "シリアル番号",
  "書類番号",
  "取引番号",
]);

const NUMBER_WORD = "\\s*(?:番号|N[O°]\\.?|NUMBER|ID|#)";

export const DOCUMENT_NUMBER_HEADINGS: { label: MaskingLabel; heading: string }[] = [
  {
    label: "書類番号",
    heading: `(?:発行|領収[書証]?|請求書?|伝票|レシート|INVOICE|RECEIPT|SLIP)${NUMBER_WORD}`,
  },
  {
    label: "取引番号",
    heading: `(?:注文|受付|承認|問い?合わ?せ|送り?状|追跡|ORDER|APPROVAL|INQUIRY|TRACKING)${NUMBER_WORD}`,
  },
];

export const MaskingLabelPolicy = {
  fromAnswer(answer: string): MaskingLabel {
    const normalized = answer.normalize("NFKC").replace(/\s/g, "").toUpperCase();
    let found: MaskingLabel | null = null;
    for (const label of MASKING_LABELS) {
      if (!normalized.includes(label.toUpperCase())) continue;
      if (found === null || label.length > found.length) found = label;
    }
    return (
      found ??
      DOCUMENT_NUMBER_HEADINGS.find(({ heading }) => new RegExp(heading).test(normalized))?.label ??
      FALLBACK_LABEL
    );
  },

  isIdentifierNumber(label: MaskingLabel): boolean {
    return IDENTIFIER_NUMBER_LABELS.has(label);
  },
};

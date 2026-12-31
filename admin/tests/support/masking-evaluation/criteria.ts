import type { Expectation } from "./truth";

export interface MaskingCriterion {
  id: string;
  expect: Exclude<Expectation, "either">;
  phrase: string;
}

export const MASKING_CRITERIA_ITEMS: MaskingCriterion[] = [
  { id: "member-phone", expect: "mask", phrase: "議員本人の電話番号" },
  { id: "member-address", expect: "mask", phrase: "議員本人の住所" },
  { id: "home-area", expect: "mask", phrase: "議員の自宅周辺だと分かる地名" },
  { id: "other-person-contact", expect: "mask", phrase: "議員以外の個人" },
  { id: "email", expect: "mask", phrase: "個人のメールアドレス" },
  { id: "card-number", expect: "mask", phrase: "カード番号" },
  { id: "card-holder", expect: "mask", phrase: "カード名義" },
  { id: "account-number", expect: "mask", phrase: "口座番号" },
  { id: "reservation-number", expect: "mask", phrase: "予約番号・航空券番号" },
  { id: "customer-number", expect: "mask", phrase: "契約番号・顧客番号" },
  { id: "document-number", expect: "mask", phrase: "書類や取引を特定する番号" },
  { id: "login-id", expect: "mask", phrase: "ログイン ID" },
  { id: "staff-full-name", expect: "mask", phrase: "取引先の社員のフルネーム" },
  { id: "issuer", expect: "keep", phrase: "店舗・事業者・発行元" },
  { id: "public-number", expect: "keep", phrase: "インボイスの登録番号・法人番号・店番号・レジ番号・便名・列車名・商品の型番" },
  { id: "office-receipt-number", expect: "keep", phrase: "事務所が付けた領収書等番号" },
  { id: "company-contact", expect: "keep", phrase: "会社の住所と電話番号" },
  { id: "staff-surname", expect: "keep", phrase: "取引先の担当者の姓だけの表記" },
  { id: "payment-facts", expect: "keep", phrase: "議員の氏名、宛名の名称、日付、金額、品目、但し書き" },
  { id: "balance", expect: "keep", phrase: "口座の残高" },
  { id: "room-number", expect: "keep", phrase: "ホテルの部屋番号" },
  { id: "memo", expect: "keep", phrase: "手書きのメモ" },
  { id: "diet-office-phone", expect: "keep", phrase: "議員会館の電話番号" },
  { id: "diet-office-address", expect: "keep", phrase: "議員会館の住所" },
];

export function promptCriteria(prompt: string): { expect: "mask" | "keep"; text: string }[] {
  return [
    ...bulletsUnder(prompt, "■ 塗る対象").map((text) => ({ expect: "mask" as const, text })),
    ...bulletsUnder(prompt, "■ 塗らない対象").map((text) => ({ expect: "keep" as const, text })),
  ];
}

function bulletsUnder(prompt: string, heading: string): string[] {
  const section = prompt.split(`${heading}\n`)[1]?.split("\n■")[0];
  if (section === undefined) throw new Error(`Heading not found in the prompt: ${heading}`);
  return section
    .split("\n")
    .filter((line) => line.startsWith("- "))
    .map((line) => line.slice(2));
}

export function matchesCriterion(
  criterion: MaskingCriterion,
  bullet: { expect: "mask" | "keep"; text: string },
): boolean {
  if (criterion.expect !== bullet.expect) return false;
  const mainClause = bullet.text.replace(/（[^（）]*）/g, "").split(/ただし|。/)[0];
  return mainClause.includes(criterion.phrase);
}

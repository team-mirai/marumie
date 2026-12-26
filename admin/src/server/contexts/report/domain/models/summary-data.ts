// why: 項目名は様式その2 の XML タグ名に合わせている（日本語の項目名は docs/reference/report-format.md）
export interface SummaryData {
  syunyuSgk: number;
  zennenKksGk: number;
  honnenSyunyuGk: number;
  sisyutuSgk: number;
  yokunenKksGk: number;

  kojinFutanKgk: number | null;
  kojinFutanSu: number | null;

  kojinKifuGk: number;
  kojinKifuBikou: string | null;
  tokuteiKifuGk: number | null;
  tokuteiKifuBikou: string | null;
  hojinKifuGk: number | null;
  hojinKifuBikou: string | null;
  seijiKifuGk: number | null;
  seijiKifuBikou: string | null;
  kifuSkeiGk: number;
  kifuSkeiBikou: string | null;
  atusenGk: number | null;
  atusenBikou: string | null;
  tokumeiKifuGk: number | null;
  tokumeiBikou: string | null;
  kifuGkeiGk: number;
  kifuGkeiBikou: string | null;
}

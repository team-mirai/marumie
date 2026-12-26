import type { MaskingRegion } from "@/server/contexts/research-fund/domain/models/masking-region";

/** ページ上の 1 文字と、その文字が占める矩形（ページ画像の画素座標） */
export interface TextChar {
  text: string;
  box: MaskingRegion;
}

/** ページ上の 1 行（左から右に並んだ文字） */
export interface TextLine {
  chars: TextChar[];
}

/**
 * 書類の 1 ページから読み取った文字とその位置（#2234）。
 * 文字情報を持つ PDF はその文字から、画像とスキャンした PDF は OCR で作る。
 * 塗る位置は LLM の座標ではなく、ここに記録した文字の位置で決める。
 */
export interface PageText {
  lines: TextLine[];
}

/**
 * PDF に埋め込まれた文字を読み取り結果として使うのに要る、空白以外の文字数の下限。
 * これに満たないページ（スキャンした PDF や、ページ番号だけが文字のページ）は OCR で読み取る
 */
export const EMBEDDED_TEXT_MIN_CHARS = 10;

export const PageTextPolicy = {
  /** 行の文字列 */
  lineText(line: TextLine): string {
    return line.chars.map((char) => char.text).join("");
  },

  /** PDF に埋め込まれた文字だけで塗る位置を決められるか。足りなければ OCR で読み取る */
  isEmbeddedTextUsable(text: PageText): boolean {
    let count = 0;
    for (const line of text.lines)
      for (const char of line.chars) if (char.text.trim() !== "") count += 1;
    return count >= EMBEDDED_TEXT_MIN_CHARS;
  },
};

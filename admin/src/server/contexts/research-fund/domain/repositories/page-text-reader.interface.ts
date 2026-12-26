import type { RasterImage } from "@/server/contexts/research-fund/domain/models/masking-region";
import type { PageText } from "@/server/contexts/research-fund/domain/models/page-text";

/** ページ画像から文字とその位置を読み取る（OCR。#2234） */
export interface PageTextReader {
  /** 返す文字の矩形は、渡したページ画像の画素座標 */
  read(image: RasterImage): Promise<PageText>;
}

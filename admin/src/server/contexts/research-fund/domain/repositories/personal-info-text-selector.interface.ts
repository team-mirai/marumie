import type { MaskingTarget } from "@/server/contexts/research-fund/domain/services/masking-target-locator";

/**
 * ページ画像と、そのページから読み取った行の文字列を見て、塗る個人情報の文字列を選ぶ（#2234）。
 * 塗る位置（画素座標）は答えさせず、読み取った文字列のどこを塗るかと塗る理由だけを答えさせる
 */
export interface PersonalInfoTextSelector {
  /**
   * jpeg はページ画像（どこに何が書かれているかの判断に使う）。
   * lines は読み取った行の文字列（返す MaskingTarget の lineIndex はこの添字）。
   * instruction は書類ごとの黒塗りへの追加の指示（無ければ null）
   */
  select(page: {
    jpeg: Uint8Array;
    lines: string[];
    instruction: string | null;
  }): Promise<MaskingTarget[]>;
}

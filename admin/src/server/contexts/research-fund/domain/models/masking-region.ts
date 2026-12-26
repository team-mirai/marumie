import type { MaskingLabel } from "@/server/contexts/research-fund/domain/models/masking-label";

/** 書類のページ画像（RGBA。1 画素 4 バイト、左上から行順） */
export interface RasterImage {
  width: number;
  height: number;
  rgba: Uint8Array;
}

/** ページ画像上の塗りつぶす矩形（画素単位。左上が原点） */
export interface MaskingRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 塗りつぶす矩形と、そこに表示する塗った情報の種類（#2236） */
export interface LabeledMaskingRegion extends MaskingRegion {
  label: MaskingLabel;
}

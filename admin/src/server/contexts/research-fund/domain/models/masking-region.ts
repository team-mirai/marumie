import type { MaskingLabel } from "@/server/contexts/research-fund/domain/models/masking-label";

export interface RasterImage {
  width: number;
  height: number;
  rgba: Uint8Array;
}

export interface MaskingRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LabeledMaskingRegion extends MaskingRegion {
  label: MaskingLabel;
}

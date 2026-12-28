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

export interface DocumentMaskingRegion extends LabeledMaskingRegion {
  page: number;
}

export const DocumentMaskingRegionPolicy = {
  fromPageImage(
    region: LabeledMaskingRegion,
    image: { width: number; height: number },
    pageIndex: number,
  ): DocumentMaskingRegion {
    return {
      page: pageIndex + 1,
      x: region.x / image.width,
      y: region.y / image.height,
      width: region.width / image.width,
      height: region.height / image.height,
      label: region.label,
    };
  },

  labels(regions: readonly DocumentMaskingRegion[]): MaskingLabel[] {
    return [...new Set(regions.map((region) => region.label))];
  },
};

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

  toPageImage(
    region: DocumentMaskingRegion,
    image: { width: number; height: number },
  ): LabeledMaskingRegion | null {
    const left = Math.max(0, Math.floor(region.x * image.width));
    const top = Math.max(0, Math.floor(region.y * image.height));
    const right = Math.min(image.width, Math.ceil((region.x + region.width) * image.width));
    const bottom = Math.min(image.height, Math.ceil((region.y + region.height) * image.height));
    if (right <= left || bottom <= top) return null;
    return { x: left, y: top, width: right - left, height: bottom - top, label: region.label };
  },

  onPage(
    regions: readonly DocumentMaskingRegion[],
    pageIndex: number,
    image: { width: number; height: number },
  ): LabeledMaskingRegion[] {
    return regions.flatMap((region) => {
      if (region.page !== pageIndex + 1) return [];
      const located = DocumentMaskingRegionPolicy.toPageImage(region, image);
      return located === null ? [] : [located];
    });
  },

  same(a: DocumentMaskingRegion, b: DocumentMaskingRegion): boolean {
    return (
      a.page === b.page &&
      a.x === b.x &&
      a.y === b.y &&
      a.width === b.width &&
      a.height === b.height
    );
  },

  labels(regions: readonly DocumentMaskingRegion[]): MaskingLabel[] {
    return [...new Set(regions.map((region) => region.label))];
  },
};

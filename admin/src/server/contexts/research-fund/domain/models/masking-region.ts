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

// why: 画素の位置を画像の幅で割って保存しているので、掛け戻すと浮動小数点の誤差で整数の境界を僅かに越え、floor / ceil で 1 画素ずれる
const PIXEL_EPSILON = 1e-6;

function snapToPixel(value: number): number {
  const nearest = Math.round(value);
  return Math.abs(value - nearest) < PIXEL_EPSILON ? nearest : value;
}

function covers(outer: MaskingRegion, inner: MaskingRegion): boolean {
  return (
    outer.x <= inner.x &&
    outer.y <= inner.y &&
    outer.x + outer.width >= inner.x + inner.width &&
    outer.y + outer.height >= inner.y + inner.height
  );
}

export function mergeMaskingRegions(
  regions: readonly LabeledMaskingRegion[],
  added: readonly LabeledMaskingRegion[],
): LabeledMaskingRegion[] {
  return added.reduce<LabeledMaskingRegion[]>(
    (merged, region) =>
      merged.some((other) => covers(other, region))
        ? merged
        : [...merged.filter((other) => !covers(region, other)), region],
    [...regions],
  );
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
    const left = Math.max(0, Math.floor(snapToPixel(region.x * image.width)));
    const top = Math.max(0, Math.floor(snapToPixel(region.y * image.height)));
    const right = Math.min(
      image.width,
      Math.ceil(snapToPixel((region.x + region.width) * image.width)),
    );
    const bottom = Math.min(
      image.height,
      Math.ceil(snapToPixel((region.y + region.height) * image.height)),
    );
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

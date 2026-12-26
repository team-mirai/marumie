import { MASKING_LABEL_GLYPHS } from "@/server/contexts/research-fund/application/services/masking-label-glyphs";
import {
  LABEL_BRIGHTNESS,
  paintMaskingLabels,
} from "@/server/contexts/research-fund/application/services/masking-label-painter";
import { fillRegions } from "@/server/contexts/research-fund/application/services/receipt-masking-service";
import { MASKING_LABELS } from "@/server/contexts/research-fund/domain/models/masking-label";
import type { LabeledMaskingRegion, RasterImage } from "@/server/contexts/research-fund/domain/models/masking-region";

function white(width: number, height: number): RasterImage {
  return { width, height, rgba: new Uint8Array(width * height * 4).fill(255) };
}

function brightness(image: RasterImage, x: number, y: number): number {
  return image.rgba[(y * image.width + x) * 4];
}

function inside(region: LabeledMaskingRegion, x: number, y: number): boolean {
  return x >= region.x && x < region.x + region.width && y >= region.y && y < region.y + region.height;
}

/** 黒く塗ってから種類の名前を描く（ReceiptMaskingService と同じ順） */
function mask(image: RasterImage, regions: LabeledMaskingRegion[]): void {
  fillRegions(image, regions);
  paintMaskingLabels(image, regions);
}

describe("paintMaskingLabels", () => {
  it("全ての種類の名前に、描くための字形がある（名前を変えたら pnpm generate:masking-label-glyphs で作り直す）", () => {
    const characters = new Set(Array.from(MASKING_LABEL_GLYPHS.characters));
    const missing = MASKING_LABELS.flatMap((label) => Array.from(label).filter((char) => !characters.has(char)));

    expect(missing).toEqual([]);
  });

  it("黒く塗った矩形の中に、種類の名前を明るい文字で描き、矩形の外には触れない", () => {
    // 文字の高さの上限はページ画像の長辺の 2%（ここでは 40 画素）
    const image = white(2000, 120);
    const region: LabeledMaskingRegion = { x: 50, y: 30, width: 300, height: 60, label: "電話番号" };

    mask(image, [region]);

    let lit = 0;
    for (let y = 0; y < image.height; y += 1)
      for (let x = 0; x < image.width; x += 1) {
        const value = brightness(image, x, y);
        if (!inside(region, x, y)) {
          expect(value).toBe(255);
          continue;
        }
        // 塗った下の白地より暗い（下が透けない）
        expect(value).toBeLessThanOrEqual(LABEL_BRIGHTNESS);
        if (value >= 128) lit += 1;
      }
    expect(lit).toBeGreaterThan(0);
    // 余白（矩形の高さの 15%）には描かない
    for (let x = region.x; x < region.x + region.width; x += 1) {
      expect(brightness(image, x, region.y)).toBe(0);
      expect(brightness(image, x, region.y + region.height - 1)).toBe(0);
    }
  });

  it("名前が入りきらない小さな矩形は、文字を描かず黒く塗ったままにする", () => {
    const image = white(2000, 2000);
    const regions: LabeledMaskingRegion[] = [
      { x: 10, y: 10, width: 80, height: 10, label: "電話番号" },
      { x: 10, y: 40, width: 30, height: 40, label: "予約注文番号" },
    ];

    mask(image, regions);

    for (const region of regions)
      for (let y = region.y; y < region.y + region.height; y += 1)
        for (let x = region.x; x < region.x + region.width; x += 1) expect(brightness(image, x, y)).toBe(0);
  });

  it("細長い矩形では、幅に収まるよう文字を縮める", () => {
    const image = white(2000, 2000);
    const region: LabeledMaskingRegion = { x: 0, y: 0, width: 120, height: 200, label: "住所" };

    mask(image, [region]);

    // 文字は余白を除いた幅（120 - 2 × 30 = 60）に収まる
    let lit = 0;
    for (let y = 0; y < region.height; y += 1)
      for (let x = 30; x < region.width - 30; x += 1) if (brightness(image, x, y) >= 128) lit += 1;
    expect(lit).toBeGreaterThan(0);
    for (let y = 0; y < region.height; y += 1)
      for (let x = 0; x < 30; x += 1) {
        expect(brightness(image, x, y)).toBe(0);
        expect(brightness(image, region.width - 1 - x, y)).toBe(0);
      }
  });

  it("大きな矩形でも、文字の高さはページ画像の長辺の 2% までにする", () => {
    const image = white(1000, 1000);
    const region: LabeledMaskingRegion = { x: 0, y: 0, width: 1000, height: 1000, label: "氏名" };

    mask(image, [region]);

    const litRows = new Set<number>();
    for (let y = 0; y < image.height; y += 1)
      for (let x = 0; x < image.width; x += 1) if (brightness(image, x, y) >= 128) litRows.add(y);
    expect(litRows.size).toBeGreaterThan(0);
    expect(Math.max(...litRows) - Math.min(...litRows) + 1).toBeLessThanOrEqual(20);
  });

  it("重なる矩形では、先に描いた名前と文字の範囲が重なる後の名前を描かない（文字が混ざらない）", () => {
    const first: LabeledMaskingRegion = { x: 50, y: 30, width: 300, height: 60, label: "電話番号" };
    const second: LabeledMaskingRegion = { x: 50, y: 30, width: 200, height: 60, label: "個人情報" };
    const alone = white(2000, 120);
    const overlapped = white(2000, 120);

    mask(alone, [first]);
    mask(overlapped, [first, second]);

    expect(overlapped.rgba).toEqual(alone.rgba);
  });
});

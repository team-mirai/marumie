import "server-only";
import { inflateSync } from "node:zlib";
import { MASKING_LABEL_GLYPHS } from "@/server/contexts/research-fund/application/services/masking-label-glyphs";
import type {
  LabeledMaskingRegion,
  RasterImage,
} from "@/server/contexts/research-fund/domain/models/masking-region";

export const LABEL_BRIGHTNESS = 224;
const MARGIN_RATIO = 0.15;
const MIN_TEXT_HEIGHT = 12;
const MAX_TEXT_HEIGHT_RATIO = 0.02;

export function paintMaskingLabels(image: RasterImage, regions: LabeledMaskingRegion[]): void {
  const maxHeight = Math.max(image.width, image.height) * MAX_TEXT_HEIGHT_RATIO;
  const painted: TextBox[] = [];
  for (const region of regions) {
    const layout = layoutLabel(region, maxHeight);
    if (layout === null || painted.some((box) => overlaps(box, layout))) continue;
    drawLabel(image, layout);
    painted.push(layout);
  }
}

interface TextBox {
  left: number;
  top: number;
  textWidth: number;
  textHeight: number;
}

interface LabelLayout extends TextBox {
  strip: LabelStrip;
  scale: number;
}

function overlaps(a: TextBox, b: TextBox): boolean {
  return (
    a.left < b.left + b.textWidth &&
    b.left < a.left + a.textWidth &&
    a.top < b.top + b.textHeight &&
    b.top < a.top + a.textHeight
  );
}

function layoutLabel(region: LabeledMaskingRegion, maxHeight: number): LabelLayout | null {
  const strip = labelStrip(region.label);
  if (strip === null) return null;
  const { height: glyphHeight } = MASKING_LABEL_GLYPHS;
  const margin = Math.round(region.height * MARGIN_RATIO);
  const availableWidth = region.width - margin * 2;
  const availableHeight = region.height - margin * 2;
  const textHeight = Math.floor(
    Math.min(availableHeight, (availableWidth * glyphHeight) / strip.width, maxHeight),
  );
  if (textHeight < MIN_TEXT_HEIGHT) return null;
  const scale = textHeight / glyphHeight;
  const textWidth = Math.min(availableWidth, Math.floor(strip.width * scale));
  const left = region.x + Math.floor((region.width - textWidth) / 2);
  const top = region.y + Math.floor((region.height - textHeight) / 2);
  return { strip, scale, left, top, textWidth, textHeight };
}

function drawLabel(image: RasterImage, layout: LabelLayout): void {
  const { strip, scale, left, top, textWidth, textHeight } = layout;
  const { height: glyphHeight } = MASKING_LABEL_GLYPHS;
  for (let y = 0; y < textHeight; y += 1) {
    const sourceTop = Math.floor(y / scale);
    const sourceBottom = Math.min(
      glyphHeight,
      Math.max(sourceTop + 1, Math.floor((y + 1) / scale)),
    );
    for (let x = 0; x < textWidth; x += 1) {
      const sourceLeft = Math.floor(x / scale);
      const sourceRight = Math.min(
        strip.width,
        Math.max(sourceLeft + 1, Math.floor((x + 1) / scale)),
      );
      let sum = 0;
      for (let sy = sourceTop; sy < sourceBottom; sy += 1)
        for (let sx = sourceLeft; sx < sourceRight; sx += 1) sum += strip.alphaAt(sx, sy);
      const alpha = sum / ((sourceBottom - sourceTop) * (sourceRight - sourceLeft));
      const value = Math.round((alpha * LABEL_BRIGHTNESS) / 255);
      const offset = ((top + y) * image.width + left + x) * 4;
      image.rgba[offset] = value;
      image.rgba[offset + 1] = value;
      image.rgba[offset + 2] = value;
      image.rgba[offset + 3] = 255;
    }
  }
}

interface LabelStrip {
  width: number;
  alphaAt: (x: number, y: number) => number;
}

function labelStrip(label: string): LabelStrip | null {
  const glyphs = loadGlyphs();
  const characters = Array.from(label).map((character) => glyphs.get(character));
  if (characters.length === 0 || characters.some((glyph) => glyph === undefined)) return null;
  const columns: { glyph: Glyph; column: number }[] = [];
  for (const glyph of characters as Glyph[])
    for (let column = 0; column < glyph.width; column += 1) columns.push({ glyph, column });
  return {
    width: columns.length,
    alphaAt: (x, y) => {
      const { glyph, column } = columns[x];
      return glyph.data[glyph.offset + y * glyph.width + column];
    },
  };
}

interface Glyph {
  width: number;
  offset: number;
  data: Uint8Array;
}

let glyphCache: Map<string, Glyph> | null = null;

function loadGlyphs(): Map<string, Glyph> {
  if (glyphCache !== null) return glyphCache;
  const data = new Uint8Array(inflateSync(Buffer.from(MASKING_LABEL_GLYPHS.data, "base64")));
  const glyphs = new Map<string, Glyph>();
  let offset = 0;
  Array.from(MASKING_LABEL_GLYPHS.characters).forEach((character, index) => {
    const width = MASKING_LABEL_GLYPHS.widths[index];
    glyphs.set(character, { width, offset, data });
    offset += width * MASKING_LABEL_GLYPHS.height;
  });
  glyphCache = glyphs;
  return glyphs;
}

import "server-only";
import { inflateSync } from "node:zlib";
import { MASKING_LABEL_GLYPHS } from "@/server/contexts/research-fund/application/services/masking-label-glyphs";
import type {
  LabeledMaskingRegion,
  RasterImage,
} from "@/server/contexts/research-fund/domain/models/masking-region";

/**
 * 描く文字の明るさ（0〜255）。塗り残した書類の白地（255）と見分けられるよう、真っ白にはしない
 */
export const LABEL_BRIGHTNESS = 224;
/** 矩形の四辺と文字の間の余白（矩形の高さに対する割合） */
const MARGIN_RATIO = 0.15;
/** 文字の高さ（画素）の下限。これより小さくしないと入らない矩形には描かない（読めない大きさで描かない） */
const MIN_TEXT_HEIGHT = 12;
/** 文字の高さの上限（ページ画像の長辺に対する割合）。LLM の座標で広めに塗った大きな矩形に、大きすぎる文字を描かない */
const MAX_TEXT_HEIGHT_RATIO = 0.02;

/**
 * 黒く塗った矩形の中に、塗った情報の種類の名前（「電話番号」など）を明るい色の文字で描く（#2236）。
 * fillRegions で塗った後に呼ぶ。渡した画像をそのまま書き換える。
 *
 * 文字は矩形の内側（余白を除いた範囲）に収まる大きさに縮めて中央に描き、矩形の外の画素には触れない。
 * 書き換える画素は文字の形だけから決まるので、塗った下の文字が透けることはない。
 * 入りきらない小さな矩形には描かず、黒く塗ったままにする。
 * 矩形どうしが重なり（LLM と規則が同じ値の長さ違いを選んだときなど）文字の範囲が先に描いた文字と重なるときは、
 * 後の方を描かない（文字が混ざって読めなくなるのを防ぐ。黒塗りは fillRegions で済んでいる）。
 */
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

/** 文字を描く範囲（画素） */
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

/** 文字の大きさと位置を決める。入りきらないか字形が無ければ null（描かない） */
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
      // 縮小先の 1 画素に対応する字形の範囲の不透明度の平均をとる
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

/** 種類の名前の字形を横に並べたもの。字形の無い文字があれば null（描かない） */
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

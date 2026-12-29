import "server-only";
import { PDFiumLibrary, type PDFiumPage } from "@hyzyla/pdfium";
import jpeg from "jpeg-js";
import { PDFDocument } from "pdf-lib";
import { PNG } from "pngjs";
import type { DocumentMime } from "@/server/contexts/research-fund/domain/models/document-format";
import type { RasterImage } from "@/server/contexts/research-fund/domain/models/masking-region";
import type {
  DocumentRasterCodec,
  ImagePdfWriter,
  RasterDocument,
} from "@/server/contexts/research-fund/domain/repositories/document-raster-codec.interface";
import { readPdfiumPageText } from "@/server/contexts/research-fund/infrastructure/raster/pdfium-embedded-text";
import {
  applyOrientation,
  readJpegOrientation,
} from "@/server/contexts/research-fund/infrastructure/raster/jpeg-orientation";

// why: 1 ページに複数の領収書を並べたスキャンの小さい文字も OCR で読めるよう、150dpi から上げた（#2234）
const RENDER_DPI = 300;
const MAX_PAGE_EDGE = 3600;
// why: 読み取りのために上げた解像度（#2234）のままだと PDF が大きくなるので、150dpi で描画していたときの上限まで縮める
const OUTPUT_MAX_EDGE = 2400;
const JPEG_QUALITY = 85;
// why: jpeg-js が展開を断る既定の画素数（maxResolutionInMP の 100 メガピクセル）と揃える
const MAX_PNG_PIXELS = 100_000_000;

// why: Vercel の関数ではネイティブバイナリや OS のコマンドに頼れないので、WASM と pure JS のライブラリだけを使う
export class PdfiumDocumentRasterCodec implements DocumentRasterCodec {
  async open(document: { bytes: Uint8Array; mime: DocumentMime }): Promise<RasterDocument> {
    if (document.mime === "application/pdf") return await openPdf(document.bytes);
    const { bytes, mime } = document;
    return {
      pageCount: 1,
      renderPage: async (index, maxEdge = MAX_PAGE_EDGE) => {
        if (index !== 0) throw new Error(`Page index out of range: ${index}`);
        const image = mime === "image/png" ? decodePng(bytes) : decodeJpeg(bytes);
        return this.shrink(image, Math.min(maxEdge, MAX_PAGE_EDGE));
      },
      readEmbeddedText: async () => ({ lines: [] }),
      close: () => {},
    };
  }

  shrink(image: RasterImage, maxEdge: number): RasterImage {
    const longEdge = Math.max(image.width, image.height);
    if (longEdge <= maxEdge) return image;
    const ratio = maxEdge / longEdge;
    return resizeByAreaAverage(
      image,
      Math.max(1, Math.round(image.width * ratio)),
      Math.max(1, Math.round(image.height * ratio)),
    );
  }

  toJpeg(image: RasterImage): Uint8Array {
    const encoded = jpeg.encode(
      { data: image.rgba, width: image.width, height: image.height },
      JPEG_QUALITY,
    );
    return new Uint8Array(encoded.data);
  }

  async createImagePdf(): Promise<ImagePdfWriter> {
    // why: pdf-lib は既定で作成日時や作成ソフトをメタデータに書き込む
    const pdf = await PDFDocument.create({ updateMetadata: false });
    return {
      addPage: async (page) => {
        const image = await pdf.embedJpg(this.toJpeg(this.shrink(page, OUTPUT_MAX_EDGE)));
        const width = (page.width * 72) / RENDER_DPI;
        const height = (page.height * 72) / RENDER_DPI;
        pdf.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
      },
      save: async () => await pdf.save(),
    };
  }
}

async function openPdf(bytes: Uint8Array): Promise<RasterDocument> {
  const library = await PDFiumLibrary.init();
  let document: Awaited<ReturnType<typeof library.loadDocument>>;
  try {
    document = await library.loadDocument(bytes);
  } catch (error) {
    library.destroy();
    throw error;
  }
  return {
    pageCount: document.getPageCount(),
    renderPage: async (index, maxEdge = MAX_PAGE_EDGE) => {
      const page = document.getPage(index);
      const scale = renderScale(page, Math.min(maxEdge, MAX_PAGE_EDGE));
      // why: @hyzyla/pdfium は不透明な白背景に REVERSE_BYTE_ORDER を付けて描くので、画素は RGBA の順で返る
      const rendered = await page.render({ scale, render: "bitmap" });
      return { width: rendered.width, height: rendered.height, rgba: rendered.data };
    },
    readEmbeddedText: async (index) => {
      const page = document.getPage(index);
      return readPdfiumPageText(page, renderedSize(page, renderScale(page, MAX_PAGE_EDGE)));
    },
    close: () => {
      document.destroy();
      library.destroy();
    },
  };
}

function renderScale(page: PDFiumPage, maxEdge: number): number {
  const { originalWidth, originalHeight } = page.getOriginalSize();
  return Math.min(RENDER_DPI / 72, maxEdge / Math.max(originalWidth, originalHeight));
}

// why: @hyzyla/pdfium の page.render と同じ丸め方（ポイントを切り捨ててから倍率をかけて切り捨てる）にする
function renderedSize(page: PDFiumPage, scale: number): { width: number; height: number } {
  const { originalWidth, originalHeight } = page.getOriginalSize();
  return {
    width: Math.floor(Math.floor(originalWidth) * scale),
    height: Math.floor(Math.floor(originalHeight) * scale),
  };
}

function decodeJpeg(bytes: Uint8Array): RasterImage {
  const decoded = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true });
  return applyOrientation(
    { width: decoded.width, height: decoded.height, rgba: decoded.data },
    readJpegOrientation(bytes),
  );
}

// why: JPEG は透過を持てず、そのまま変換すると透過部分が黒くなる
function decodePng(bytes: Uint8Array): RasterImage {
  // why: PNG の IHDR は 16〜19 バイト目が幅、20〜23 バイト目が高さ。展開すると巨大な画像でメモリを使い果たすので、先に確かめる
  if (bytes.length < 24) throw new Error("PNG is too short");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(16) * view.getUint32(20) > MAX_PNG_PIXELS)
    throw new Error(`PNG is too large: ${view.getUint32(16)} x ${view.getUint32(20)}`);
  const decoded = PNG.sync.read(Buffer.from(bytes));
  const rgba = new Uint8Array(decoded.data);
  for (let i = 0; i < rgba.length; i += 4) {
    const alpha = rgba[i + 3] / 255;
    for (let c = 0; c < 3; c += 1)
      rgba[i + c] = Math.round(rgba[i + c] * alpha + 255 * (1 - alpha));
    rgba[i + 3] = 255;
  }
  return { width: decoded.width, height: decoded.height, rgba };
}

function resizeByAreaAverage(image: RasterImage, width: number, height: number): RasterImage {
  const rgba = new Uint8Array(width * height * 4);
  const scaleX = image.width / width;
  const scaleY = image.height / height;
  for (let y = 0; y < height; y += 1) {
    const top = Math.floor(y * scaleY);
    const bottom = Math.max(top + 1, Math.floor((y + 1) * scaleY));
    for (let x = 0; x < width; x += 1) {
      const left = Math.floor(x * scaleX);
      const right = Math.max(left + 1, Math.floor((x + 1) * scaleX));
      const sum = [0, 0, 0, 0];
      for (let sy = top; sy < bottom; sy += 1) {
        for (let sx = left; sx < right; sx += 1) {
          const offset = (sy * image.width + sx) * 4;
          for (let c = 0; c < 4; c += 1) sum[c] += image.rgba[offset + c];
        }
      }
      const count = (bottom - top) * (right - left);
      const target = (y * width + x) * 4;
      for (let c = 0; c < 4; c += 1) rgba[target + c] = Math.round(sum[c] / count);
    }
  }
  return { width, height, rgba };
}

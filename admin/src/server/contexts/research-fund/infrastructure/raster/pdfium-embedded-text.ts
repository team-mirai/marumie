import "server-only";
import type { PDFiumPage } from "@hyzyla/pdfium";
import type {
  PageText,
  TextChar,
  TextLine,
} from "@/server/contexts/research-fund/domain/models/page-text";

/**
 * @hyzyla/pdfium が公開していない、PDFium の文字の位置を読む関数（WASM の export）。
 * PDFiumPage.getText は文字列しか返さないので、同じ module から直接呼ぶ
 */
interface PdfiumTextModule {
  _FPDFText_LoadPage(page: number): number;
  _FPDFText_ClosePage(textPage: number): void;
  _FPDFText_CountChars(textPage: number): number;
  _FPDFText_GetUnicode(textPage: number, index: number): number;
  _FPDFText_GetCharBox(
    textPage: number,
    index: number,
    left: number,
    right: number,
    bottom: number,
    top: number,
  ): number;
  _FPDF_PageToDevice(
    page: number,
    startX: number,
    startY: number,
    sizeX: number,
    sizeY: number,
    rotate: number,
    pageX: number,
    pageY: number,
    deviceX: number,
    deviceY: number,
  ): number;
  _FPDF_ClosePage(page: number): void;
  HEAPF64: Float64Array;
  HEAP32: Int32Array;
  wasmExports: { malloc(size: number): number; free(pointer: number): void };
}

/** PDFiumPage が private に持つ、WASM の module とページのハンドル */
interface PdfiumPageInternals {
  module: PdfiumTextModule;
  pageIdx: number;
}

/**
 * PDF のページに埋め込まれた文字を、行ごとに位置付きで読む（#2234）。
 * 文字の矩形は、ページを width × height 画素に描画したときの画素座標（ページの回転も描画と同じに扱う）。
 * 読み終えたらページを閉じる（渡したページはもう使えない）。
 */
export function readPdfiumPageText(
  page: PDFiumPage,
  size: { width: number; height: number },
): PageText {
  const { module, pageIdx } = page as unknown as PdfiumPageInternals;
  const textPage = module._FPDFText_LoadPage(pageIdx);
  if (!textPage) {
    module._FPDF_ClosePage(pageIdx);
    return { lines: [] };
  }
  // GetCharBox の 4 つの double と、PageToDevice の 2 つの int を受け取る領域
  const buffer = module.wasmExports.malloc(8 * 4 + 4 * 2);
  try {
    const toDevice = (x: number, y: number): [number, number] => {
      module._FPDF_PageToDevice(
        pageIdx,
        0,
        0,
        size.width,
        size.height,
        0,
        x,
        y,
        buffer + 32,
        buffer + 36,
      );
      return [module.HEAP32[(buffer + 32) >> 2], module.HEAP32[(buffer + 36) >> 2]];
    };
    const lines: TextLine[] = [];
    let current: TextChar[] = [];
    const count = module._FPDFText_CountChars(textPage);
    for (let index = 0; index < count; index += 1) {
      const text = String.fromCodePoint(module._FPDFText_GetUnicode(textPage, index));
      if (text === "\r" || text === "\n") {
        if (current.length > 0) lines.push({ chars: current });
        current = [];
        continue;
      }
      // 文字を持たない領域（PDFium が補った空白など）は矩形を取れないので、大きさの無い矩形にする
      if (
        !module._FPDFText_GetCharBox(textPage, index, buffer, buffer + 8, buffer + 16, buffer + 24)
      ) {
        current.push({ text, box: { x: 0, y: 0, width: 0, height: 0 } });
        continue;
      }
      const [left, right, bottom, top] = [0, 1, 2, 3].map((i) => module.HEAPF64[(buffer >> 3) + i]);
      const [x1, y1] = toDevice(left, top);
      const [x2, y2] = toDevice(right, bottom);
      const x = Math.min(x1, x2);
      const y = Math.min(y1, y2);
      current.push({
        text,
        box: { x, y, width: Math.max(x1, x2) - x, height: Math.max(y1, y2) - y },
      });
    }
    if (current.length > 0) lines.push({ chars: current });
    return { lines };
  } finally {
    module.wasmExports.free(buffer);
    module._FPDFText_ClosePage(textPage);
    module._FPDF_ClosePage(pageIdx);
  }
}

import "server-only";
import type { PDFiumPage } from "@hyzyla/pdfium";
import type {
  PageText,
  TextChar,
  TextLine,
} from "@/server/contexts/research-fund/domain/models/page-text";

// why: @hyzyla/pdfium の getText は文字列しか返さないので、公開されていない WASM の関数を直接呼んで文字の位置を読む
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

// why: @hyzyla/pdfium は WASM の module とページのハンドルを private にしている
interface PdfiumPageInternals {
  module: PdfiumTextModule;
  pageIdx: number;
}

// why: PDFium は、英字の直後のハイフンで改行している箇所を単語の途中の改行とみなし、ハイフンを U+0002 に置き換え、改行を返さずに次の行をつなげる
const PDFIUM_LINE_END_HYPHEN = "\u0002";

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
  // why: GetCharBox は double 4 つ、PageToDevice は int 2 つをポインタの先に書き込む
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
      const unicode = String.fromCodePoint(module._FPDFText_GetUnicode(textPage, index));
      const endsLine = unicode === PDFIUM_LINE_END_HYPHEN;
      const text = endsLine ? "-" : unicode;
      if (text === "\r" || text === "\n") {
        if (current.length > 0) lines.push({ chars: current });
        current = [];
        continue;
      }
      // why: PDFium が補った空白などには、GetCharBox が矩形を返さない
      if (
        !module._FPDFText_GetCharBox(textPage, index, buffer, buffer + 8, buffer + 16, buffer + 24)
      ) {
        current.push({ text, box: { x: 0, y: 0, width: 0, height: 0 } });
      } else {
        const [left, right, bottom, top] = [0, 1, 2, 3].map(
          (i) => module.HEAPF64[(buffer >> 3) + i],
        );
        const [x1, y1] = toDevice(left, top);
        const [x2, y2] = toDevice(right, bottom);
        const x = Math.min(x1, x2);
        const y = Math.min(y1, y2);
        current.push({
          text,
          box: { x, y, width: Math.max(x1, x2) - x, height: Math.max(y1, y2) - y },
        });
      }
      if (endsLine) {
        lines.push({ chars: current });
        current = [];
      }
    }
    if (current.length > 0) lines.push({ chars: current });
    return { lines };
  } finally {
    module.wasmExports.free(buffer);
    module._FPDFText_ClosePage(textPage);
    module._FPDF_ClosePage(pageIdx);
  }
}

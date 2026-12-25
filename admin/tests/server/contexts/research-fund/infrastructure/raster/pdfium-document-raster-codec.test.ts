import { readFile } from "fs/promises";
import { join } from "path";
import { PDFiumLibrary } from "@hyzyla/pdfium";
import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib";
import type { DocumentMime } from "@/server/contexts/research-fund/domain/models/document-format";
import type {
  RasterImage,
} from "@/server/contexts/research-fund/domain/models/masking-region";
import { PdfiumDocumentRasterCodec } from "@/server/contexts/research-fund/infrastructure/raster/pdfium-document-raster-codec";

const DATA_DIR = join(process.cwd(), "tests/data/research-fund");
const codec = new PdfiumDocumentRasterCodec();

/** 単色の画像を作る */
function solid(width: number, height: number, [r, g, b]: [number, number, number]): RasterImage {
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < rgba.length; i += 4) rgba.set([r, g, b, 255], i);
  return { width, height, rgba };
}

/** 書類を開いて全ページを画像にする */
async function renderAll(bytes: Uint8Array, mime: DocumentMime): Promise<RasterImage[]> {
  const document = await codec.open({ bytes, mime });
  try {
    const pages: RasterImage[] = [];
    for (let index = 0; index < document.pageCount; index += 1)
      pages.push(await document.renderPage(index));
    return pages;
  } finally {
    document.close();
  }
}

/** ページ画像を順に追加して PDF を作る */
async function toImagePdf(pages: RasterImage[]): Promise<Uint8Array> {
  const pdf = await codec.createImagePdf();
  for (const page of pages) await pdf.addPage(page);
  return await pdf.save();
}

/** PDF の各ページのテキストとページ数を pdfium で読む */
async function readPdf(bytes: Uint8Array): Promise<{ pageCount: number; texts: string[] }> {
  const library = await PDFiumLibrary.init();
  const document = await library.loadDocument(bytes);
  const texts = [...document.pages()].map((page) => page.getText());
  const pageCount = document.getPageCount();
  document.destroy();
  library.destroy();
  return { pageCount, texts };
}

describe("PdfiumDocumentRasterCodec", () => {
  it("PDF は開いた時点でページ数が分かる", async () => {
    const bytes = new Uint8Array(await readFile(join(DATA_DIR, "masking-dummy-receipts.pdf")));
    const document = await codec.open({ bytes, mime: "application/pdf" });

    expect(document.pageCount).toBe(2);
    document.close();
  });

  it("JPEG・PNG は 1 ページとして開く", async () => {
    const bytes = new Uint8Array(await readFile(join(DATA_DIR, "amazon-receipt-01.png")));
    const document = await codec.open({ bytes, mime: "image/png" });

    expect(document.pageCount).toBe(1);
    await expect(document.renderPage(1)).rejects.toThrow("Page index out of range: 1");
    document.close();
  });

  it("PDF は全ページを 300dpi の画像にする（小さい文字も OCR で読めるように）", async () => {
    const bytes = new Uint8Array(await readFile(join(DATA_DIR, "masking-dummy-receipts.pdf")));
    const pages = await renderAll(bytes, "application/pdf");

    expect(pages).toHaveLength(2);
    for (const page of pages) {
      // A4（595 × 842 pt）を 300dpi で描画した大きさ
      expect(page.width).toBeCloseTo((595 * 300) / 72, -1);
      expect(page.height).toBeCloseTo((842 * 300) / 72, -1);
      expect(page.rgba).toHaveLength(page.width * page.height * 4);
    }
    // 白背景に文字が描かれている（真っ白でも真っ黒でもない）
    const darkPixels = pages[0].rgba.filter((value, i) => i % 4 === 0 && value < 128).length;
    expect(darkPixels).toBeGreaterThan(0);
    expect(darkPixels).toBeLessThan(pages[0].width * pages[0].height * 0.5);
  });

  it("PDF を画像にしても色の並びは入れ替わらない", async () => {
    // 赤一色のページを描画して、R と B が入れ替わって青くならないことを確かめる
    const source = await PDFDocument.create();
    source.addPage([72, 72]).drawRectangle({ x: 0, y: 0, width: 72, height: 72, color: rgb(1, 0, 0) });
    const [page] = await renderAll(await source.save(), "application/pdf");

    const center = ((page.height >> 1) * page.width + (page.width >> 1)) * 4;
    expect([...page.rgba.subarray(center, center + 4)]).toEqual([255, 0, 0, 255]);
  });

  it("PNG は 1 ページの画像にする", async () => {
    const bytes = new Uint8Array(await readFile(join(DATA_DIR, "amazon-receipt-01.png")));
    const pages = await renderAll(bytes, "image/png");

    expect(pages).toHaveLength(1);
    expect(pages[0].rgba).toHaveLength(pages[0].width * pages[0].height * 4);
  });

  it("JPEG は 1 ページの画像にし、長辺 3600 画素を超える写真は縮める", async () => {
    const bytes = codec.toJpeg(solid(4000, 2000, [200, 50, 50]));
    const [page] = await renderAll(bytes, "image/jpeg");

    expect({ width: page.width, height: page.height }).toEqual({ width: 3600, height: 1800 });
    // JPEG の圧縮で多少ずれても色は保たれる
    expect(page.rgba[0]).toBeGreaterThan(180);
    expect(page.rgba[1]).toBeLessThan(80);
  });

  it("画素数が 100 メガピクセルを超える PNG は展開せずに失敗する", async () => {
    // IHDR の幅・高さだけ 20000 × 20000 に書き換える（展開する前に止まるので中身は壊れていてよい）
    const bytes = new Uint8Array(await readFile(join(DATA_DIR, "amazon-receipt-01.png")));
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    view.setUint32(16, 20000);
    view.setUint32(20, 20000);

    await expect(renderAll(bytes, "image/png")).rejects.toThrow(
      "PNG is too large: 20000 x 20000",
    );
  });

  it("透過のある PNG は白い背景に重ねる", async () => {
    const { PNG } = await import("pngjs");
    const png = new PNG({ width: 2, height: 1 });
    png.data.set([0, 0, 0, 0, 0, 0, 0, 255]);
    const [page] = await renderAll(new Uint8Array(PNG.sync.write(png)), "image/png");

    expect([...page.rgba]).toEqual([255, 255, 255, 255, 0, 0, 0, 255]);
  });

  describe("readEmbeddedText", () => {
    it("PDF に埋め込まれた文字を、行ごとに、描画したページ画像の画素座標の位置付きで返す", async () => {
      const source = await PDFDocument.create();
      const font = await source.embedFont(StandardFonts.Helvetica);
      const page = source.addPage([200, 100]);
      page.drawText("TEL 03-1111", { x: 20, y: 70, size: 10, font });
      page.drawText("No. 42", { x: 20, y: 40, size: 10, font });
      const document = await codec.open({ bytes: await source.save(), mime: "application/pdf" });

      const image = await document.renderPage(0);
      const text = await document.readEmbeddedText(0);
      document.close();

      expect(text.lines.map((line) => line.chars.map((char) => char.text).join(""))).toEqual([
        "TEL 03-1111",
        "No. 42",
      ]);
      // 300dpi で描画するので 1 pt = 300 / 72 画素。「T」の左端は x = 20 pt、上端は文字の高さぶんベースライン（上から 30 pt）より上
      const scale = 300 / 72;
      const [first] = text.lines[0].chars;
      expect(first.box.x).toBeCloseTo(20 * scale, -1);
      expect(first.box.y + first.box.height).toBeCloseTo(30 * scale, -1);
      expect(first.box.height).toBeGreaterThan(5 * scale);
      // 「0」は「TEL 」の幅だけ右にある
      const zero = text.lines[0].chars[4];
      expect(zero.box.x).toBeCloseTo((20 + font.widthOfTextAtSize("TEL ", 10)) * scale, -1);
      // 2 行目は 1 行目より 30 pt 下
      expect(text.lines[1].chars[0].box.y - first.box.y).toBeCloseTo(30 * scale, -1);
      // 文字の位置はページ画像の中にある
      for (const line of text.lines)
        for (const char of line.chars) expect(char.box.x + char.box.width).toBeLessThanOrEqual(image.width);
    });

    it("回転したページでも、描画した画像の向きでの位置を返す", async () => {
      const source = await PDFDocument.create();
      const font = await source.embedFont(StandardFonts.Helvetica);
      const page = source.addPage([200, 100]);
      page.drawText("ABCDEFGHIJ", { x: 20, y: 70, size: 10, font });
      page.setRotation(degrees(90));
      const document = await codec.open({ bytes: await source.save(), mime: "application/pdf" });

      const image = await document.renderPage(0);
      const text = await document.readEmbeddedText(0);
      document.close();

      // 90 度回転したページは縦長に描画され、横書きの文字は上から下へ並ぶ
      expect(image.height).toBeGreaterThan(image.width);
      const [a, b] = text.lines[0].chars;
      expect(b.box.y).toBeGreaterThan(a.box.y);
      expect(a.box.height).toBeGreaterThan(a.box.width * 0.5);
    });

    it("JPEG・PNG は埋め込まれた文字を持たない", async () => {
      const bytes = new Uint8Array(await readFile(join(DATA_DIR, "amazon-receipt-01.png")));
      const document = await codec.open({ bytes, mime: "image/png" });

      expect(await document.readEmbeddedText(0)).toEqual({ lines: [] });
      document.close();
    });
  });

  describe("shrink", () => {
    it("長辺が上限以下ならそのまま返す", () => {
      const image = solid(100, 50, [0, 0, 0]);
      expect(codec.shrink(image, 100)).toBe(image);
    });

    it("縦横比を保って縮め、色は範囲の平均になる", () => {
      // 左半分が白、右半分が黒の 4 × 2 画像を 2 × 1 に縮める
      const image = solid(4, 2, [255, 255, 255]);
      for (const x of [2, 3]) for (const y of [0, 1]) image.rgba.set([0, 0, 0, 255], (y * 4 + x) * 4);

      const shrunk = codec.shrink(image, 2);

      expect({ width: shrunk.width, height: shrunk.height }).toEqual({ width: 2, height: 1 });
      expect([...shrunk.rgba]).toEqual([255, 255, 255, 255, 0, 0, 0, 255]);
    });
  });

  describe("createImagePdf", () => {
    it("ページ画像だけで構成された PDF を作り、テキスト・メタデータは持たない", async () => {
      const pdf = await toImagePdf([solid(300, 600, [255, 255, 255]), solid(600, 300, [0, 0, 0])]);
      const { pageCount, texts } = await readPdf(pdf);

      expect(pageCount).toBe(2);
      expect(texts).toEqual(["", ""]);
      const raw = Buffer.from(pdf).toString("latin1");
      for (const key of ["/Producer", "/Creator", "/CreationDate", "/Title", "/Annots", "/Font"])
        expect(raw).not.toContain(key);
    });

    it("読み取りのために上げた解像度のページ画像は、長辺 2400 画素に縮めて埋め込み、ページの大きさは描画した PDF と同じに保つ", async () => {
      const bytes = new Uint8Array(await readFile(join(DATA_DIR, "masking-dummy-receipts.pdf")));
      const [page] = await renderAll(bytes, "application/pdf");
      const pdf = await toImagePdf([page]);

      const library = await PDFiumLibrary.init();
      const document = await library.loadDocument(pdf);
      const rendered = document.getPage(0);
      const { originalWidth, originalHeight } = rendered.getOriginalSize();
      const [image] = [...rendered.objects()];
      const size = image.type === "image" ? await image.render() : null;
      document.destroy();
      library.destroy();

      expect(originalWidth).toBeCloseTo(595, -1);
      expect(originalHeight).toBeCloseTo(842, -1);
      expect(size === null ? null : Math.max(size.width, size.height)).toBe(2400);
    });

    it("PDF を画像にしてから組み直すと、ページ数は同じでテキストは残らない", async () => {
      const bytes = new Uint8Array(await readFile(join(DATA_DIR, "masking-dummy-receipts.pdf")));
      expect((await readPdf(bytes)).texts[0]).toContain("090-9876-5432");

      const pages = await renderAll(bytes, "application/pdf");
      const { pageCount, texts } = await readPdf(await toImagePdf(pages));

      expect(pageCount).toBe(2);
      expect(texts).toEqual(["", ""]);
    });
  });
});

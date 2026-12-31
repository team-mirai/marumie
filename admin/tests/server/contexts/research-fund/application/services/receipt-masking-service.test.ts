import { readFile } from "fs/promises";
import { join } from "path";
import { PDFiumLibrary } from "@hyzyla/pdfium";
import { degrees, PDFDocument, StandardFonts } from "pdf-lib";
import {
  detectionMaxEdge,
  fillRegions,
  MaskingPageLimitError,
  ReceiptMaskingService,
  toPageRegions,
} from "@/server/contexts/research-fund/application/services/receipt-masking-service";
import { LABEL_BRIGHTNESS } from "@/server/contexts/research-fund/application/services/masking-label-painter";
import type { DocumentMime } from "@/server/contexts/research-fund/domain/models/document-format";
import { MAX_MASKING_PAGES } from "@/server/contexts/research-fund/domain/models/document-masking";
import type { RasterImage } from "@/server/contexts/research-fund/domain/models/masking-region";
import type { DocumentRasterCodec } from "@/server/contexts/research-fund/domain/repositories/document-raster-codec.interface";
import type { PageTextReader } from "@/server/contexts/research-fund/domain/repositories/page-text-reader.interface";
import type { PersonalInfoRegionDetector } from "@/server/contexts/research-fund/domain/repositories/personal-info-region-detector.interface";
import type { PersonalInfoTextSelector } from "@/server/contexts/research-fund/domain/repositories/personal-info-text-selector.interface";
import { PaddleOcrPageTextReader } from "@/server/contexts/research-fund/infrastructure/ocr/paddle-ocr-page-text-reader";
import { PdfiumDocumentRasterCodec } from "@/server/contexts/research-fund/infrastructure/raster/pdfium-document-raster-codec";

const DATA_DIR = join(process.cwd(), "tests/data/research-fund");

function white(width: number, height: number): RasterImage {
  return { width, height, rgba: new Uint8Array(width * height * 4).fill(255) };
}

async function renderAll(
  codec: DocumentRasterCodec,
  bytes: Uint8Array,
  mime: DocumentMime = "application/pdf",
): Promise<RasterImage[]> {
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

async function blankPdf(pageCount: number): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  for (let i = 0; i < pageCount; i += 1) pdf.addPage([72, 72]);
  return await pdf.save();
}

const selectNothing: PersonalInfoTextSelector = { select: async () => [] };
const detectNothing: PersonalInfoRegionDetector = { detect: async () => [] };
const unusedReader: PageTextReader = {
  read: async () => {
    throw new Error("OCR should not be used");
  },
};

function buildService(
  codec: DocumentRasterCodec,
  overrides: {
    reader?: PageTextReader;
    selector?: PersonalInfoTextSelector;
    detector?: PersonalInfoRegionDetector;
  } = {},
): ReceiptMaskingService {
  return new ReceiptMaskingService(
    codec,
    overrides.reader ?? unusedReader,
    overrides.selector ?? selectNothing,
    overrides.detector ?? detectNothing,
  );
}

function capturingCodec(): { codec: DocumentRasterCodec; pages: RasterImage[] } {
  const real = new PdfiumDocumentRasterCodec();
  const pages: RasterImage[] = [];
  const codec: DocumentRasterCodec = {
    open: (document) => real.open(document),
    shrink: (image, maxEdge) => real.shrink(image, maxEdge),
    toJpeg: (image) => real.toJpeg(image),
    createImagePdf: async () => {
      const writer = await real.createImagePdf();
      return {
        addPage: async (page) => {
          pages.push({ ...page, rgba: page.rgba.slice() });
          await writer.addPage(page);
        },
        save: () => writer.save(),
      };
    },
  };
  return { codec, pages };
}

function hiddenRatio(image: RasterImage, region: Box): number {
  let hidden = 0;
  for (let y = region.y; y < region.y + region.height; y += 1)
    for (let x = region.x; x < region.x + region.width; x += 1) {
      if (Math.max(...pixel(image, x, y).slice(0, 3)) <= LABEL_BRIGHTNESS) hidden += 1;
    }
  return hidden / (region.width * region.height);
}

function hasLabelInk(image: RasterImage, region: Box): boolean {
  for (let y = region.y; y < region.y + region.height; y += 1)
    for (let x = region.x; x < region.x + region.width; x += 1) if (pixel(image, x, y)[0] >= 128) return true;
  return false;
}

function hasInk(image: RasterImage, region: Box): boolean {
  for (let y = region.y; y < region.y + region.height; y += 1)
    for (let x = region.x; x < region.x + region.width; x += 1) if (pixel(image, x, y)[0] < 128) return true;
  return false;
}

type Box = { x: number; y: number; width: number; height: number };

function inkBox(original: RasterImage, area: Box): Box {
  let [left, top, right, bottom] = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, -1, -1];
  for (let y = area.y; y < area.y + area.height; y += 1)
    for (let x = area.x; x < area.x + area.width; x += 1) {
      if (pixel(original, x, y)[0] >= 128) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  if (right < 0) throw new Error("no ink in area");
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

function paintedRatio(original: RasterImage, masked: RasterImage, area: Box): number {
  let background = 0;
  let painted = 0;
  for (let y = area.y; y < area.y + area.height; y += 1)
    for (let x = area.x; x < area.x + area.width; x += 1) {
      if (pixel(original, x, y)[0] < 200) continue;
      background += 1;
      const [r, g, b] = pixel(masked, x, y);
      if (r === 0 && g === 0 && b === 0) painted += 1;
    }
  return painted / background;
}

function selectorFor(values: string[]) {
  const calls: { lines: string[]; instruction: string | null; jpeg: Uint8Array }[] = [];
  const selector: PersonalInfoTextSelector = {
    async select(page) {
      calls.push(page);
      return values.flatMap((value) => {
        const lineIndex = page.lines.findIndex((line) => line.replace(/\s/g, "").includes(value));
        return lineIndex === -1 ? [] : [{ lineIndex, text: value, label: "電話番号" as const }];
      });
    },
  };
  return { selector, calls };
}

function pixel(image: RasterImage, x: number, y: number): number[] {
  const offset = (y * image.width + x) * 4;
  return [...image.rgba.slice(offset, offset + 4)];
}

describe("detectionMaxEdge", () => {
  function tokens(page: { width: number; height: number }, edge: number): number {
    const ratio = Math.min(1, edge / Math.max(page.width, page.height));
    const width = Math.round(page.width * ratio);
    const height = Math.round(page.height * ratio);
    return Math.ceil(width / 28) * Math.ceil(height / 28);
  }

  it("A4 縦のページは、長辺 1568 画素では画像トークン数が上限を超えるので、上限に収まるまで縮める", () => {
    const page = { width: 1240, height: 1754 };
    const edge = detectionMaxEdge(page);

    expect(tokens(page, 1568)).toBeGreaterThan(1568);
    expect(edge).toBeLessThan(1568);
    expect(tokens(page, edge)).toBeLessThanOrEqual(1568);
    expect(tokens(page, edge + 1)).toBeGreaterThan(1568);
  });

  it("細長いページは長辺 1568 画素で止める", () => {
    expect(detectionMaxEdge({ width: 400, height: 3000 })).toBe(1568);
  });

  it("小さいページは縮めない", () => {
    expect(detectionMaxEdge({ width: 600, height: 800 })).toBe(800);
  });
});

describe("toPageRegions", () => {
  it("縮小画像の座標を元のページ画像の座標に直し、余白を足す", () => {
    const regions = toPageRegions(
      [{ x: 100, y: 50, width: 200, height: 20 }],
      { width: 1000, height: 500 },
      { width: 2000, height: 1000 },
      0.006,
    );

    expect(regions).toEqual([{ x: 188, y: 88, width: 424, height: 64 }]);
  });

  it("ページからはみ出す矩形はページ内に収め、幅か高さが無くなるものは捨てる", () => {
    const regions = toPageRegions(
      [
        { x: -10, y: 990, width: 50, height: 100 },
        { x: 2000, y: 0, width: 100, height: 100 },
        { x: 10, y: 10, width: -50, height: 10 },
      ],
      { width: 1000, height: 1000 },
      { width: 1000, height: 1000 },
      0.006,
    );

    expect(regions).toEqual([{ x: 0, y: 984, width: 46, height: 16 }]);
  });
});

describe("fillRegions", () => {
  it("矩形の範囲だけを黒で塗る（複製を作らず、渡した画像をそのまま塗る）", () => {
    const filled = white(4, 3);
    fillRegions(filled, [{ x: 1, y: 1, width: 2, height: 1 }]);

    expect(pixel(filled, 1, 1)).toEqual([0, 0, 0, 255]);
    expect(pixel(filled, 2, 1)).toEqual([0, 0, 0, 255]);
    expect(pixel(filled, 0, 1)).toEqual([255, 255, 255, 255]);
    expect(pixel(filled, 3, 1)).toEqual([255, 255, 255, 255]);
    expect(pixel(filled, 1, 0)).toEqual([255, 255, 255, 255]);
    expect(pixel(filled, 1, 2)).toEqual([255, 255, 255, 255]);
  });
});

describe("ReceiptMaskingService（LLM のみ差し替え）", () => {
  // why: PDFium と OCR を実際に動かすので、CI の並列実行では jest の既定の 5 秒を超えることがある
  const RASTER_TIMEOUT_MS = 60_000;
  const codec = new PdfiumDocumentRasterCodec();

  it("文字情報を持つ PDF は、全ページで読み取った行を添えて塗る文字列を尋ね、同じページ数の PDF を返す", async () => {
    const bytes = new Uint8Array(await readFile(join(DATA_DIR, "masking-dummy-receipts.pdf")));
    const { selector, calls } = selectorFor(["090-9876-5432", "080-2468-1357"]);

    const result = await buildService(codec, { selector }).mask({
      bytes,
      mime: "application/pdf",
      instruction: "注文者の氏名もマスクして",
    });

    expect(result.mime).toBe("application/pdf");
    expect(result.regions).toHaveLength(2);
    expect(calls).toHaveLength(2);
    expect(calls[0].lines.join("\n")).toContain("文具のさくら堂");
    expect(calls[1].lines.join("\n")).toContain("ホテル青葉");
    for (const call of calls) {
      expect([...call.jpeg.slice(0, 2)]).toEqual([0xff, 0xd8]);
      expect(call.instruction).toBe("注文者の氏名もマスクして");
    }
    expect(await renderAll(codec, result.bytes)).toHaveLength(2);
  }, RASTER_TIMEOUT_MS);

  it("請求番号と金額が同じ行にある請求書の PDF で、請求番号だけを塗り金額は残す", async () => {
    const source = await PDFDocument.create();
    const font = await source.embedFont(StandardFonts.Helvetica);
    const page = source.addPage([595, 842]);
    const line = { prefix: "Invoice No. ", value: "INV-2024-00123", gap: "      Amount ", amount: "12,345 JPY" };
    page.drawText(`${line.prefix}${line.value}${line.gap}${line.amount}`, { x: 50, y: 780, size: 11, font });
    const bytes = await source.save();
    const [original] = await renderAll(codec, bytes);
    const { codec: capturing, pages } = capturingCodec();
    const { selector, calls } = selectorFor([line.value]);

    const result = await buildService(capturing, { selector }).mask({ bytes, mime: "application/pdf" });

    expect(result.regions).toHaveLength(1);
    // why: PDFium は続く空白を 1 つにまとめて読む
    expect(calls[0].lines).toEqual(["Invoice No. INV-2024-00123 Amount 12,345 JPY"]);
    const [masked] = pages;
    const scale = masked.width / 595;
    const area = (before: string, text: string): Box => ({
      x: Math.round((50 + font.widthOfTextAtSize(before, 11)) * scale),
      y: Math.round((842 - 780 - 11) * scale),
      width: Math.round(font.widthOfTextAtSize(text, 11) * scale),
      height: Math.round(14 * scale),
    });
    const valueBox = inkBox(original, area(line.prefix, line.value));
    expect(hiddenRatio(masked, valueBox)).toBe(1);
    expect(hasLabelInk(masked, valueBox)).toBe(true);
    expect(paintedRatio(original, masked, inkBox(original, area(`${line.prefix}${line.value}${line.gap}`, line.amount)))).toBe(0);
    expect(paintedRatio(original, masked, inkBox(original, area("", line.prefix.trim())))).toBe(0);
  }, RASTER_TIMEOUT_MS);

  it.each([
    ["行ごとに答えたとき", (head: string, tail: string) => [head, tail]],
    ["1 件につなげて答えたとき", (head: string, tail: string) => [`${head}${tail}`]],
  ])("1 ページに並ぶ領収書の、ハイフンで折り返す番号だけを行ごとに塗る（LLM が%s）", async (_, answer) => {
    const source = await PDFDocument.create();
    const font = await source.embedFont(StandardFonts.Helvetica);
    const page = source.addPage([842, 595]);
    const size = 8;
    const receipts = Array.from({ length: 8 }, (_, index) => ({
      x: 30 + (index % 4) * 205,
      y: index < 4 ? 550 : 260,
      head: `0000aaa${index}-11bb-22cc-${index % 2 === 0 ? "12ab" : "12a4"}-`,
      tail: `34cdef56789${index}`,
    }));
    const rows = receipts.flatMap(({ x, y, head, tail }) => [
      { text: "Dummy Ride Inc.", x, y, secret: false },
      { text: "Order ID", x, y: y - 20, secret: false },
      { text: head, x, y: y - 32, secret: true },
      { text: tail, x, y: y - 44, secret: true },
      { text: "2024/01/23", x, y: y - 56, secret: false },
      { text: "Total 1,234 JPY", x, y: y - 68, secret: false },
    ]);
    for (const { text, x, y } of rows) page.drawText(text, { x, y, size, font });
    const bytes = await source.save();
    const [original] = await renderAll(codec, bytes);
    const { codec: capturing, pages } = capturingCodec();
    const selector: PersonalInfoTextSelector = {
      select: async ({ lines }) =>
        receipts.flatMap(({ head, tail }) =>
          answer(head, tail).map((text) => ({
            lineIndex: lines.indexOf(text === tail ? tail : head),
            text,
            label: "予約注文番号" as const,
          })),
        ),
    };

    const result = await buildService(capturing, { selector }).mask({ bytes, mime: "application/pdf" });

    expect(result.regions).toHaveLength(receipts.length * 2);
    const [masked] = pages;
    const scale = masked.width / 842;
    for (const { text, x, y, secret } of rows) {
      const ink = inkBox(original, {
        x: Math.round((x - 1) * scale),
        y: Math.round((595 - y - 7) * scale),
        width: Math.round((font.widthOfTextAtSize(text, size) + 2) * scale),
        height: Math.round(9 * scale),
      });
      expect({ text, ratio: secret ? hiddenRatio(masked, ink) : paintedRatio(original, masked, ink) }).toEqual({
        text,
        ratio: secret ? 1 : 0,
      });
    }
  }, RASTER_TIMEOUT_MS);

  it("合成した書類の公開領収書は、塗った箇所に種類の名前が読める形で入り、塗る前の文字は取り出せない", async () => {
    const source = await PDFDocument.create();
    const font = await source.embedFont(StandardFonts.Helvetica);
    source.addPage([595, 842]).drawText("Tel 090-1234-5678", { x: 50, y: 780, size: 16, font });
    const bytes = await source.save();

    const result = await buildService(codec).mask({ bytes, mime: "application/pdf" });

    expect(result.regions).toHaveLength(1);
    const library = await PDFiumLibrary.init();
    const document = await library.loadDocument(result.bytes);
    const text = [...document.pages()].map((page) => page.getText()).join("");
    document.destroy();
    library.destroy();
    expect(text.trim()).toBe("");
    const [published] = await renderAll(codec, result.bytes);
    const read = (await new PaddleOcrPageTextReader().read(published)).lines.map((line) =>
      line.chars.map((char) => char.text).join(""),
    );
    expect(read.join("\n")).toContain("電話番号");
    expect(read.join("").replace(/\D/g, "")).not.toContain("09012345678");
  }, RASTER_TIMEOUT_MS);

  it("振込明細の画像は OCR で読み取り、「電話番号」欄の値だけを塗って、その下の行の「取扱番号」は塗らない", async () => {
    const bytes = new Uint8Array(await readFile(join(DATA_DIR, "masking-transfer-slip.png")));
    const phone = { x: 295, y: 205, width: 400, height: 47 };
    const phoneLabel = { x: 50, y: 205, width: 240, height: 47 };
    const handlingNumber = { x: 295, y: 253, width: 400, height: 44 };
    const amount = { x: 295, y: 298, width: 400, height: 44 };
    const [original] = await renderAll(codec, bytes, "image/png");
    const { codec: capturing, pages } = capturingCodec();
    const { selector, calls } = selectorFor(["090-1234-5678"]);

    const result = await buildService(capturing, { reader: new PaddleOcrPageTextReader(), selector }).mask({
      bytes,
      mime: "image/png",
    });

    expect(calls[0].lines).toEqual(
      expect.arrayContaining([expect.stringContaining("090-1234-5678"), expect.stringContaining("7788123")]),
    );
    expect(result.regions).toHaveLength(1);
    const [masked] = pages;
    expect(hiddenRatio(masked, inkBox(original, phone))).toBe(1);
    expect(paintedRatio(original, masked, inkBox(original, phoneLabel))).toBe(0);
    expect(paintedRatio(original, masked, inkBox(original, handlingNumber))).toBe(0);
    expect(paintedRatio(original, masked, inkBox(original, amount))).toBe(0);
  }, RASTER_TIMEOUT_MS);

  it("塗ると答えた文字列が読み取った文字に見つからないページは、LLM の座標でも広めに塗る", async () => {
    const bytes = new Uint8Array(await readFile(join(DATA_DIR, "masking-dummy-receipts.pdf")));
    const select = jest
      .fn()
      .mockResolvedValueOnce([{ lineIndex: null, text: "読み取れていない番号", label: "会員番号" }])
      .mockResolvedValueOnce([]);
    const detect = jest.fn().mockImplementation(async (page: { width: number; height: number }) => [
      {
        x: Math.floor(page.width / 2) - 50,
        y: Math.floor(page.height / 2) - 50,
        width: 100,
        height: 100,
        label: "会員番号",
      },
    ]);
    const { codec: capturing, pages } = capturingCodec();

    const result = await buildService(capturing, { selector: { select }, detector: { detect } }).mask({
      bytes,
      mime: "application/pdf",
      instruction: "追加の指示",
    });

    expect(detect).toHaveBeenCalledTimes(1);
    expect(detect).toHaveBeenCalledWith(expect.objectContaining({ instruction: "追加の指示" }));
    const [call] = detect.mock.calls[0] as [{ width: number; height: number }];
    expect(Math.max(call.width, call.height)).toBeLessThanOrEqual(1568);
    expect(Math.ceil(call.width / 28) * Math.ceil(call.height / 28)).toBeLessThanOrEqual(1568);
    expect(result.regions).toHaveLength(3);
    const center = pixel(pages[0], Math.floor(pages[0].width / 2), Math.floor(pages[0].height / 2));
    expect(center.slice(0, 3)).toEqual([0, 0, 0]);
    expect(pixel(pages[1], Math.floor(pages[1].width / 2), Math.floor(pages[1].height / 2))[0]).toBeGreaterThan(0);
  }, RASTER_TIMEOUT_MS);

  it("LLM が塗ると答えなくても、形で決まる個人情報（携帯電話の番号）は規則で塗る", async () => {
    const bytes = new Uint8Array(await readFile(join(DATA_DIR, "masking-dummy-receipts.pdf")));
    const detect = jest.fn().mockResolvedValue([]);

    const result = await buildService(codec, { detector: { detect } }).mask({ bytes, mime: "application/pdf" });

    expect(result.regions).toHaveLength(2);
    expect(detect).not.toHaveBeenCalled();
  }, RASTER_TIMEOUT_MS);

  it("LLM と規則が同じ文字列を塗るとしたら、1 箇所として数える", async () => {
    const bytes = new Uint8Array(await readFile(join(DATA_DIR, "masking-dummy-receipts.pdf")));
    const { selector } = selectorFor(["090-9876-5432", "〒176-0099"]);

    const result = await buildService(codec, { selector }).mask({ bytes, mime: "application/pdf" });

    expect(result.regions).toHaveLength(3);
  }, RASTER_TIMEOUT_MS);

  it("隠した予約番号が、前のページの発行番号に含まれていれば、発行番号の全体を塗り、金額と登録番号は残す", async () => {
    const source = await PDFDocument.create();
    const font = await source.embedFont(StandardFonts.Helvetica);
    const first = source.addPage([595, 842]);
    first.drawText("Ref 1234567890123", { x: 50, y: 780, size: 14, font });
    first.drawText("Total 123456 JPY", { x: 50, y: 740, size: 14, font });
    first.drawText("T1234560000000", { x: 50, y: 700, size: 14, font });
    source.addPage([595, 842]).drawText("RESERVATION CODE 123456", { x: 50, y: 780, size: 14, font });
    const bytes = await source.save();
    const { codec: capturing, pages } = capturingCodec();

    const result = await buildService(capturing).mask({ bytes, mime: "application/pdf" });

    expect(result.regions.map(({ page, label }) => ({ page, label }))).toEqual([
      { page: 1, label: "予約番号" },
      { page: 2, label: "予約番号" },
    ]);
    const [original] = await renderAll(codec, bytes);
    const scale = original.width / 595;
    const prefix = font.widthOfTextAtSize("Ref ", 14);
    const box = inkBox(original, {
      x: Math.round((50 + prefix) * scale),
      y: Math.round((842 - 780 - 14) * scale),
      width: Math.round((font.widthOfTextAtSize("1234567890123", 14) + 2) * scale),
      height: Math.round(18 * scale),
    });
    expect(hiddenRatio(pages[0], box)).toBe(1);
  }, RASTER_TIMEOUT_MS);

  it("AI が書類の番号に別の種類を答えても、見出しで決まる種類の名前を出す", async () => {
    const source = await PDFDocument.create();
    const font = await source.embedFont(StandardFonts.Helvetica);
    source.addPage([595, 842]).drawText("Order No. D01-551234", { x: 50, y: 780, size: 14, font });
    const { selector } = selectorFor(["D01-551234"]);

    const result = await buildService(codec, { selector }).mask({ bytes: await source.save(), mime: "application/pdf" });

    expect(result.regions.map(({ label }) => label)).toEqual(["取引番号"]);
  }, RASTER_TIMEOUT_MS);

  it("返す位置を原本のページに重ねると、公開領収書でマスクした場所と一致する（大きさ・向きの違うページを含む）", async () => {
    const source = await PDFDocument.create();
    const font = await source.embedFont(StandardFonts.Helvetica);
    const phone = "090-1234-5678";
    source.addPage([595, 842]).drawText(`Tel ${phone}`, { x: 50, y: 780, size: 16, font });
    source.addPage([842, 595]).drawText(`Tel ${phone}`, { x: 500, y: 60, size: 16, font });
    source.addPage([300, 300]);
    const rotated = source.addPage([595, 842]);
    rotated.setRotation(degrees(90));
    rotated.drawText(`Tel ${phone}`, { x: 300, y: 200, size: 16, font, rotate: degrees(90) });
    const bytes = await source.save();

    const result = await buildService(codec, { reader: { read: async () => ({ lines: [] }) } }).mask({
      bytes,
      mime: "application/pdf",
    });

    expect(result.regions.map(({ page, label }) => ({ page, label }))).toEqual([
      { page: 1, label: "電話番号" },
      { page: 2, label: "電話番号" },
      { page: 4, label: "電話番号" },
    ]);
    expect(JSON.stringify(result.regions)).not.toContain(phone);
    const originals = await renderAll(codec, bytes);
    const published = await renderAll(codec, result.bytes);
    const toBox = (image: RasterImage, region: Box, margin: number): Box => {
      const x = Math.round(region.x * image.width) - margin;
      const y = Math.round(region.y * image.height) - margin;
      return {
        x,
        y,
        width: Math.round((region.x + region.width) * image.width) + margin - x,
        height: Math.round((region.y + region.height) * image.height) + margin - y,
      };
    };
    const edgesOf = (box: Box): Box[] => [
      { ...box, height: 1 },
      { ...box, y: box.y + box.height - 1, height: 1 },
      { ...box, width: 1 },
      { ...box, x: box.x + box.width - 1, width: 1 },
    ];
    const inside = -4;
    const outside = 6;
    for (const region of result.regions) {
      const original = originals[region.page - 1];
      const masked = published[region.page - 1];
      expect(hasInk(original, toBox(original, region, inside))).toBe(true);
      expect(hiddenRatio(masked, toBox(masked, region, inside))).toBeGreaterThan(0.95);
      for (const edge of edgesOf(toBox(masked, region, inside))) expect(hiddenRatio(masked, edge)).toBe(1);
      for (const edge of edgesOf(toBox(masked, region, outside))) expect(hiddenRatio(masked, edge)).toBe(0);
    }
  }, RASTER_TIMEOUT_MS);

  it("1 か所もマスクしなかった書類は、位置を空の配列で返す", async () => {
    const result = await buildService(codec, { reader: { read: async () => ({ lines: [] }) } }).mask({
      bytes: await blankPdf(1),
      mime: "application/pdf",
    });

    expect(result.regions).toEqual([]);
  }, RASTER_TIMEOUT_MS);

  it("画像を渡すと 1 ページの PDF を返す", async () => {
    const bytes = new Uint8Array(await readFile(join(DATA_DIR, "amazon-receipt-01.png")));
    const select = jest.fn().mockResolvedValue([]);
    const read = jest.fn().mockResolvedValue({ lines: [] });

    const result = await buildService(codec, { selector: { select }, reader: { read } }).mask({
      bytes,
      mime: "image/png",
    });

    expect(await renderAll(codec, result.bytes)).toHaveLength(1);
    expect(read).toHaveBeenCalledTimes(1);
    expect(select).toHaveBeenCalledWith(expect.objectContaining({ instruction: null, lines: [] }));
  }, RASTER_TIMEOUT_MS);

  it("塗る箇所の判定に失敗したら、マスクしないまま返さずに失敗する", async () => {
    const bytes = new Uint8Array(await readFile(join(DATA_DIR, "masking-dummy-receipts.pdf")));
    const selector: PersonalInfoTextSelector = {
      select: jest.fn().mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("rate limited")),
    };

    await expect(buildService(codec, { selector }).mask({ bytes, mime: "application/pdf" })).rejects.toThrow(
      "Failed to detect personal info on page 2: rate limited",
    );
  }, RASTER_TIMEOUT_MS);

  it("OCR に失敗したら、マスクしないまま返さずに失敗する", async () => {
    const reader: PageTextReader = { read: jest.fn().mockRejectedValue(new Error("model not found")) };

    await expect(
      buildService(codec, { reader }).mask({ bytes: await blankPdf(1), mime: "application/pdf" }),
    ).rejects.toThrow("Failed to read text on page 1: model not found");
  }, RASTER_TIMEOUT_MS);

  it(`${MAX_MASKING_PAGES + 1} ページ以上の PDF は、LLM を呼ばずにページ数の上限を超えたエラーで失敗する`, async () => {
    const select = jest.fn().mockResolvedValue([]);

    const result = buildService(codec, { selector: { select } }).mask({
      bytes: await blankPdf(MAX_MASKING_PAGES + 1),
      mime: "application/pdf",
    });

    await expect(result).rejects.toThrow(MaskingPageLimitError);
    await expect(result).rejects.toThrow("21ページあり、マスクできるページ数の上限（20ページ）を超えています");
    expect(select).not.toHaveBeenCalled();
  }, RASTER_TIMEOUT_MS);

  it(`${MAX_MASKING_PAGES} ページちょうどの PDF はマスクできる`, async () => {
    const select = jest.fn().mockResolvedValue([]);

    const result = await buildService(codec, {
      selector: { select },
      reader: { read: async () => ({ lines: [] }) },
    }).mask({
      bytes: await blankPdf(MAX_MASKING_PAGES),
      mime: "application/pdf",
    });

    expect(select).toHaveBeenCalledTimes(MAX_MASKING_PAGES);
    expect(await renderAll(codec, result.bytes)).toHaveLength(MAX_MASKING_PAGES);
  }, RASTER_TIMEOUT_MS);
});

describe("ReceiptMaskingService（ページ画像の持ち方）", () => {
  function trackingCodec(pageCount: number) {
    const state = { rendered: 0, added: 0, closed: false, saved: false };
    const events: string[] = [];
    const codec: DocumentRasterCodec = {
      open: async () => ({
        pageCount,
        renderPage: async (index) => {
          state.rendered += 1;
          events.push(`render ${index}`);
          return white(300, 400);
        },
        readEmbeddedText: async () => ({ lines: [] }),
        close: () => {
          state.closed = true;
        },
      }),
      shrink: (image, maxEdge) => (Math.max(image.width, image.height) <= maxEdge ? image : white(30, 40)),
      toJpeg: () => new Uint8Array([0xff, 0xd8]),
      createImagePdf: async () => ({
        addPage: async () => {
          events.push(`add ${state.added}`);
          state.added += 1;
        },
        save: async () => {
          state.saved = true;
          return new Uint8Array();
        },
      }),
    };
    return { codec, state, events };
  }

  it.each([1, 5, MAX_MASKING_PAGES])(
    "%i ページの書類でも、全ページを判定した後に 1 ページずつ描き直して PDF に追加する（ページ画像をためない）",
    async (pageCount) => {
      const { codec, state, events } = trackingCodec(pageCount);
      const pages = Array.from({ length: pageCount }, (_, index) => index);

      await buildService(codec, { reader: { read: async () => ({ lines: [] }) } }).mask({
        bytes: new Uint8Array(),
        mime: "application/pdf",
      });

      expect(state).toEqual({ rendered: pageCount * 2, added: pageCount, closed: true, saved: true });
      expect(events).toEqual([
        ...pages.map((index) => `render ${index}`),
        ...pages.flatMap((index) => [`render ${index}`, `add ${index}`]),
      ]);
    },
  );

  it("ページ数が上限を超えるときは、ページを 1 枚も描画せずに書類を閉じる", async () => {
    const { codec, state } = trackingCodec(MAX_MASKING_PAGES + 1);

    await expect(
      buildService(codec, { reader: { read: async () => ({ lines: [] }) } }).mask({
        bytes: new Uint8Array(),
        mime: "application/pdf",
      }),
    ).rejects.toThrow(MaskingPageLimitError);

    expect(state).toMatchObject({ rendered: 0, closed: true, saved: false });
  });

  it("途中のページで失敗しても書類を閉じる", async () => {
    const { codec, state } = trackingCodec(3);
    const select = jest.fn().mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("rate limited"));

    await expect(
      buildService(codec, { reader: { read: async () => ({ lines: [] }) }, selector: { select } }).mask({
        bytes: new Uint8Array(),
        mime: "application/pdf",
      }),
    ).rejects.toThrow("Failed to detect personal info on page 2: rate limited");

    expect(state).toMatchObject({ rendered: 2, added: 0, closed: true, saved: false });
  });
});

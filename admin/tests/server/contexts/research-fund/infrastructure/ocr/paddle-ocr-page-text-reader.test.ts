import { readFile } from "fs/promises";
import { join } from "path";
import { PageTextPolicy } from "@/server/contexts/research-fund/domain/models/page-text";
import {
  decodeCtc,
  findRegions,
  PaddleOcrPageTextReader,
} from "@/server/contexts/research-fund/infrastructure/ocr/paddle-ocr-page-text-reader";
import { PdfiumDocumentRasterCodec } from "@/server/contexts/research-fund/infrastructure/raster/pdfium-document-raster-codec";

describe("decodeCtc", () => {
  /** 各時刻で最も確率の高いクラスを並べた出力を作る（3 クラス: 0 = blank, 1, 2） */
  function probabilities(best: number[]): Float32Array {
    const data = new Float32Array(best.length * 3);
    best.forEach((c, step) => {
      data[step * 3 + c] = 0.9;
    });
    return data;
  }

  it("同じクラスが続く時刻は 1 文字にまとめ、blank は捨て、続いた時刻の中央を文字の位置にする", () => {
    expect(decodeCtc(probabilities([0, 1, 1, 0, 2, 0, 0, 2, 2, 2]), 10, 3)).toEqual([
      { classIndex: 1, center: 1.5, score: expect.closeTo(0.9) },
      { classIndex: 2, center: 4, score: expect.closeTo(0.9) },
      { classIndex: 2, center: 8, score: expect.closeTo(0.9) },
    ]);
  });

  it("blank だけなら文字は無い", () => {
    expect(decodeCtc(probabilities([0, 0, 0]), 3, 3)).toEqual([]);
  });
});

describe("findRegions", () => {
  it("文字らしい画素のつながりごとに矩形をとり、PaddleOCR と同じ割合で広げる。小さすぎる領域は捨てる", () => {
    const width = 40;
    const height = 20;
    const probability = new Float32Array(width * height);
    // 10 × 4 の領域と、1 画素だけの点
    for (let y = 5; y < 9; y += 1) for (let x = 5; x < 15; x += 1) probability[y * width + x] = 0.9;
    probability[2 * width + 30] = 0.9;

    const regions = findRegions(probability, width, height);

    // 広げる幅は 面積 40 × 1.5 ÷ 周長 28
    const distance = (40 * 1.5) / 28;
    expect(regions).toEqual([{ x: 5 - distance, y: 5 - distance, width: 10 + distance * 2, height: 4 + distance * 2 }]);
  });
});

describe("PaddleOcrPageTextReader（実際のモデル）", () => {
  it("架空の振込明細の画像から、日本語と数字の行を、文字ごとの位置付きで読み取る", async () => {
    const codec = new PdfiumDocumentRasterCodec();
    const bytes = new Uint8Array(await readFile(join(process.cwd(), "tests/data/research-fund/masking-transfer-slip.png")));
    const document = await codec.open({ bytes, mime: "image/png" });
    const image = await document.renderPage(0);
    document.close();

    const text = await new PaddleOcrPageTextReader().read(image);

    const lines = text.lines.map((line) => PageTextPolicy.lineText(line).replace(/\s/g, ""));
    expect(lines).toEqual(
      expect.arrayContaining(["振込明細", "電話番号", "090-1234-5678", "取扱番号", "7788123"]),
    );
    // 上から順に並ぶ
    expect(lines.indexOf("電話番号")).toBeLessThan(lines.indexOf("取扱番号"));
    // 電話番号の値の文字は、左から順に、見出しより右・下の行より上に並ぶ
    const phone = text.lines[lines.indexOf("090-1234-5678")];
    const handling = text.lines[lines.indexOf("7788123")];
    for (let i = 1; i < phone.chars.length; i += 1)
      expect(phone.chars[i].box.x).toBeGreaterThanOrEqual(phone.chars[i - 1].box.x);
    expect(phone.chars[0].box.x).toBeGreaterThan(290);
    expect(phone.chars[0].box.y + phone.chars[0].box.height).toBeLessThan(handling.chars[0].box.y + 5);
  }, 60_000);
});

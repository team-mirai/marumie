/**
 * 黒塗りした箇所に描く種類の名前（MASKING_LABELS）の字形を作り、
 * src/server/contexts/research-fund/application/services/masking-label-glyphs.ts に書き出す（#2236）。
 *
 * 公開用の版を作るサーバーレス関数には日本語のフォントが無く、フォントを読み込んで描くライブラリも入れていない。
 * そこで、使う文字の分だけ字形を前もって画像にしておき、実行時はそれを並べて描く。
 *
 * MASKING_LABELS を足したり変えたりしたら、admin で次を実行する（フォントをダウンロードするのでネットワークが要る）:
 *   pnpm generate:masking-label-glyphs
 *
 * 字形は Noto Sans JP Bold（SIL Open Font License 1.1）から作る。
 */
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import fontkit from "@pdf-lib/fontkit";
import { PDFiumLibrary } from "@hyzyla/pdfium";
import { PDFDocument, rgb } from "pdf-lib";
import { MASKING_LABELS } from "@/server/contexts/research-fund/domain/models/masking-label";

const FONT_URL =
  "https://github.com/notofonts/noto-cjk/raw/165c01b46ea533872e002e0785ff17e44f6d97d8/Sans/SubsetOTF/JP/NotoSansJP-Bold.otf";
/** 字形の高さ（画素）。300dpi で描いたページの、ふつうの大きさの文字の行の高さ程度にする */
const GLYPH_HEIGHT = 48;
/** 字形の高さのうち、ベースラインより下の割合（Noto Sans CJK の字面枠の下端は -0.12em） */
const DESCENT_RATIO = 0.12;
const OUTPUT = join(
  process.cwd(),
  "src/server/contexts/research-fund/application/services/masking-label-glyphs.ts",
);

async function main(): Promise<void> {
  const response = await fetch(FONT_URL);
  if (!response.ok) throw new Error(`Failed to download font: ${response.status}`);
  const fontBytes = new Uint8Array(await response.arrayBuffer());

  const characters = Array.from(new Set(MASKING_LABELS.join(""))).sort();
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(fontBytes);
  const widths = characters.map((character) =>
    Math.ceil(font.widthOfTextAtSize(character, GLYPH_HEIGHT)),
  );
  characters.forEach((character, index) => {
    const page = pdf.addPage([widths[index], GLYPH_HEIGHT]);
    page.drawText(character, {
      x: 0,
      y: GLYPH_HEIGHT * DESCENT_RATIO,
      size: GLYPH_HEIGHT,
      font,
      color: rgb(0, 0, 0),
    });
  });

  // 白地に黒で描いて、暗さを不透明度にする
  const library = await PDFiumLibrary.init();
  const document = await library.loadDocument(await pdf.save());
  const alphas: Uint8Array[] = [];
  for (let index = 0; index < characters.length; index += 1) {
    const image = await document.getPage(index).render({ scale: 1, render: "bitmap" });
    if (image.width !== widths[index] || image.height !== GLYPH_HEIGHT)
      throw new Error(`Unexpected glyph size for ${characters[index]}: ${image.width} x ${image.height}`);
    const alpha = new Uint8Array(image.width * image.height);
    for (let pixel = 0; pixel < alpha.length; pixel += 1) alpha[pixel] = 255 - image.data[pixel * 4];
    alphas.push(alpha);
  }
  document.destroy();
  library.destroy();

  const data = Buffer.from(deflateSync(Buffer.concat(alphas), { level: 9 })).toString("base64");
  const source = `// このファイルは scripts/generate-masking-label-glyphs.ts が作る。手で書き換えない（#2236）。
// 字形は Noto Sans JP Bold（SIL Open Font License 1.1。https://openfontlicense.org）から作った。

/** 黒塗りした箇所に描く種類の名前の字形 */
export const MASKING_LABEL_GLYPHS = {
  /** 字形の高さ（画素） */
  height: ${GLYPH_HEIGHT},
  /** 字形のある文字 */
  characters: ${JSON.stringify(characters.join(""))},
  /** characters の各文字の幅（画素） */
  widths: [${widths.join(", ")}],
  /** characters の順に、各文字の幅 × 高さの不透明度（0〜255。左上から行順）を並べ、deflate して base64 にしたもの */
  data: ${JSON.stringify(data)},
} as const;
`;
  await writeFile(OUTPUT, source);
  console.log(`Wrote ${characters.length} glyphs to ${OUTPUT}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

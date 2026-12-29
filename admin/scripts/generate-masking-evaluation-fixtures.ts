import { readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium, type Page } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import {
  MASKING_CRITERIA_ITEMS,
  type MaskingCriterion,
} from "../tests/support/masking-evaluation/criteria";
import {
  EVALUATION_DIR,
  type TruthDocument,
  type TruthPage,
} from "../tests/support/masking-evaluation/truth";

const SOURCE_DIR = join(EVALUATION_DIR, "sources");
const NOTO_CJK =
  "https://github.com/notofonts/noto-cjk/raw/165c01b46ea533872e002e0785ff17e44f6d97d8/Sans/SubsetOTF/JP";
const FONTS = [
  { family: "Eval Sans", weight: 400, url: `${NOTO_CJK}/NotoSansJP-Regular.otf` },
  { family: "Eval Sans", weight: 700, url: `${NOTO_CJK}/NotoSansJP-Bold.otf` },
  {
    family: "Eval Hand",
    weight: 400,
    url: "https://github.com/google/fonts/raw/008f47aa68a60f07e4f6adc926ab78e19a88d92f/ofl/yomogi/Yomogi-Regular.ttf",
  },
];
const PAGE_WIDTH = 792;
const PAGE_HEIGHT = 1120;
const POINTS_PER_PIXEL = 72 / 96;
const IMAGE_SCALE = 2.5;
const JPEG_QUALITY = 72;
const FIXED_DATE = new Date("2026-01-01T00:00:00Z");

const OUTPUTS = {
  pdf: { extension: "pdf", mime: "application/pdf", format: "文字データの入った PDF" },
  "scan-pdf": { extension: "pdf", mime: "application/pdf", format: "スキャンの PDF（画像だけ）" },
  jpeg: { extension: "jpg", mime: "image/jpeg", format: "写真の JPEG" },
  png: { extension: "png", mime: "image/png", format: "画面を写した PNG" },
} as const;
type Output = keyof typeof OUTPUTS;

interface GeneratedFixture {
  document: TruthDocument;
  output: Output;
  bytes: Uint8Array;
}

async function main(): Promise<void> {
  const css = (await readFile(join(SOURCE_DIR, "base.css"), "utf8")) + (await fontFaces());
  const sources = (await readdir(SOURCE_DIR)).filter((name) => name.endsWith(".html")).sort();
  const browser = await chromium.launch();
  const generated: GeneratedFixture[] = [];
  try {
    const context = await browser.newContext({
      viewport: { width: PAGE_WIDTH, height: PAGE_HEIGHT },
      deviceScaleFactor: IMAGE_SCALE,
    });
    // why: tsx（esbuild）は関数に __name の呼び出しを挿し込むが、ブラウザの中には __name が無い
    await context.addInitScript("globalThis.__name = (value) => value;");
    for (const name of sources) {
      const page = await context.newPage();
      await page.goto("about:blank");
      await page.setContent(await readFile(join(SOURCE_DIR, name), "utf8"));
      await page.addStyleTag({ content: css });
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      generated.push(await generate(page, name.replace(/\.html$/, "")));
      await page.close();
      console.log(`Generated ${name}`);
    }
  } finally {
    await browser.close();
  }
  await replaceFixtures(generated);
}

async function replaceFixtures(generated: GeneratedFixture[]): Promise<void> {
  const index = readme(generated);
  for (const name of await readdir(EVALUATION_DIR))
    if (/\.(pdf|jpg|png|truth\.json)$/.test(name)) await rm(join(EVALUATION_DIR, name));
  for (const { document, bytes } of generated) {
    await writeFile(join(EVALUATION_DIR, document.file), bytes);
    await writeFile(join(EVALUATION_DIR, `${document.id}.truth.json`), stringifyTruth(document));
  }
  await writeFile(join(EVALUATION_DIR, "README.md"), index);
}

async function fontFaces(): Promise<string> {
  const faces = await Promise.all(
    FONTS.map(async ({ family, weight, url }) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Failed to download font: ${response.status} ${url}`);
      const data = Buffer.from(await response.arrayBuffer()).toString("base64");
      return `@font-face { font-family: "${family}"; font-weight: ${weight}; src: url(data:font/opentype;base64,${data}); }`;
    }),
  );
  return faces.join("\n");
}

async function generate(page: Page, id: string): Promise<GeneratedFixture> {
  const output = await page.evaluate(() => document.documentElement.dataset.output);
  if (output === undefined || !(output in OUTPUTS)) throw new Error(`Unknown output: ${output}`);
  const { extension, mime } = OUTPUTS[output as Output];
  const truth: TruthDocument = {
    id,
    title: await page.title(),
    file: `${id}.${extension}`,
    mime,
    embeddedText: output === "pdf",
    pages: await page.evaluate(collectTruth),
  };
  return {
    document: truth,
    output: output as Output,
    bytes: await render(page, output as Output),
  };
}

async function render(page: Page, output: Output): Promise<Uint8Array> {
  if (output === "pdf") {
    const pdf = await page.pdf({
      width: `${PAGE_WIDTH}px`,
      height: `${PAGE_HEIGHT}px`,
      printBackground: true,
    });
    return await savePdf(await PDFDocument.load(pdf, { updateMetadata: false }));
  }
  const sections = await page.locator("section").all();
  if (output !== "scan-pdf") {
    if (sections.length !== 1) throw new Error("An image fixture must have exactly one page");
    return output === "png"
      ? await sections[0].screenshot({ type: "png" })
      : await sections[0].screenshot({ type: "jpeg", quality: JPEG_QUALITY });
  }
  const pdf = await PDFDocument.create({ updateMetadata: false });
  const width = PAGE_WIDTH * POINTS_PER_PIXEL;
  const height = PAGE_HEIGHT * POINTS_PER_PIXEL;
  for (const section of sections) {
    const image = await pdf.embedJpg(
      await section.screenshot({ type: "jpeg", quality: JPEG_QUALITY }),
    );
    pdf.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
  }
  return await savePdf(pdf);
}

async function savePdf(pdf: PDFDocument): Promise<Uint8Array> {
  pdf.setCreationDate(FIXED_DATE);
  pdf.setModificationDate(FIXED_DATE);
  return await pdf.save();
}

function collectTruth(): TruthPage[] {
  const canvas = document.createElement("canvas").getContext("2d");
  if (canvas === null) throw new Error("Canvas is not available");
  const round = (value: number) => Math.round(value * 1e5) / 1e5;

  return [...document.querySelectorAll("section")].map((section) => {
    const page = section.getBoundingClientRect();
    const runs: TruthPage["runs"] = [];
    const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (parent === null) continue;
      const mark = parent.closest("x-mask, x-keep, x-any");
      const style = getComputedStyle(parent);
      const fontSize = Number.parseFloat(style.fontSize);
      canvas.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      let previousTop = Number.NaN;
      let run: TruthPage["runs"][number] | null = null;
      let offset = 0;
      for (const char of node.textContent ?? "") {
        const range = document.createRange();
        range.setStart(node, offset);
        offset += char.length;
        range.setEnd(node, offset);
        if (char.trim() === "") continue;
        const rect = range.getClientRects()[0];
        if (rect === undefined) throw new Error(`No position for ${char}`);
        if (run === null || Math.abs(rect.top - previousTop) > fontSize / 2) {
          const item = mark?.getAttribute("item") ?? null;
          const why = mark?.getAttribute("why") ?? null;
          const tag = mark?.tagName.toLowerCase();
          run = {
            text: "",
            expect: tag === "x-mask" ? "mask" : tag === "x-any" ? "either" : "keep",
            ...(item === null ? {} : { item }),
            ...(why === null ? {} : { why }),
            fontSize,
            boxes: [],
          };
          runs.push(run);
        }
        previousTop = rect.top;
        const ink = canvas.measureText(char);
        const lineHeight = ink.fontBoundingBoxAscent + ink.fontBoundingBoxDescent;
        const left = -ink.actualBoundingBoxLeft / ink.width;
        const right = ink.actualBoundingBoxRight / ink.width;
        const top = (ink.fontBoundingBoxAscent - ink.actualBoundingBoxAscent) / lineHeight;
        const bottom = (ink.fontBoundingBoxAscent + ink.actualBoundingBoxDescent) / lineHeight;
        run.text += char;
        run.boxes.push([
          round((rect.left - page.left + rect.width * left) / page.width),
          round((rect.top - page.top + rect.height * top) / page.height),
          round((rect.width * (right - left)) / page.width),
          round((rect.height * (bottom - top)) / page.height),
        ]);
      }
    }
    return { width: page.width, height: page.height, runs };
  });
}

function stringifyTruth(document: TruthDocument): string {
  const { pages, ...rest } = document;
  const body = pages
    .map(
      ({ runs, ...page }) =>
        `{${JSON.stringify(page).slice(1, -1)},"runs":[\n${runs.map((run) => JSON.stringify(run)).join(",\n")}\n]}`,
    )
    .join(",\n");
  return `{${JSON.stringify(rest).slice(1, -1)},"pages":[\n${body}\n]}\n`;
}

function readme(generated: GeneratedFixture[]): string {
  const documents = generated.map(({ document }) => document);
  const criteriaRow = (criterion: MaskingCriterion) => {
    const ids = documents
      .filter(({ pages }) =>
        pages.some(({ runs }) =>
          runs.some((run) => run.item === criterion.id && run.expect === criterion.expect),
        ),
      )
      .map(({ id }) => id);
    return `| ${criterion.expect === "mask" ? "塗る" : "塗らない"} | ${criterion.phrase} | \`${criterion.id}\` | ${ids.join("、")} |`;
  };
  const either = new Map<string, string[]>();
  for (const { id, pages } of documents)
    for (const { runs } of pages)
      for (const { why, text } of runs)
        if (why !== undefined) either.set(why, [...(either.get(why) ?? []), `${id}「${text}」`]);

  return `# マスクの漏れと塗りすぎを測る架空の領収書

このファイルは \`pnpm --filter admin generate:masking-evaluation-fixtures\` が作るので、直接編集しません。
元は \`sources/\` の HTML です。氏名・住所・番号・店名はすべて架空です（議員会館の所在地だけは公開されている実物）。

HTML では、塗る値を \`<x-mask item="項目">\`、どちらでもよい値を \`<x-any why="決まっていないこと">\` で囲みます。
それ以外の文字はすべて「塗ってはいけない」になります。\`<x-keep item="項目">\` は、塗らない対象の項目との対応を示すだけの印で、正解は変わりません。

## 書類

| 書類 | 種類 | 形式 | ページ数 |
|---|---|---|---|
${generated.map(({ document, output }) => `| ${document.id} | ${document.title} | ${OUTPUTS[output].format} | ${document.pages.length} |`).join("\n")}

## ルールの項目と書類の対応

| 塗る・塗らない | \`personal-info-masking-prompt.ts\` の項目 | \`item\` | 書類 |
|---|---|---|---|
${MASKING_CRITERIA_ITEMS.map(criteriaRow).join("\n")}

## どちらでもよいとした値

ルールの文面から塗るか塗らないかが決まらない値です。

${[...either].map(([why, places]) => `- ${why}：${places.join("、")}`).join("\n")}
`;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

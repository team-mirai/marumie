import { config } from "dotenv";
import { mkdir, readFile, writeFile } from "fs/promises";
import { dirname, join } from "path";

config({ path: join(process.cwd(), ".env.local") });

import { PDFiumLibrary } from "@hyzyla/pdfium";
import { ReceiptMaskingService } from "@/server/contexts/research-fund/application/services/receipt-masking-service";
import { VercelAIPersonalInfoRegionDetector } from "@/server/contexts/research-fund/infrastructure/llm/vercel-ai-personal-info-region-detector";
import { VercelAIPersonalInfoTextSelector } from "@/server/contexts/research-fund/infrastructure/llm/vercel-ai-personal-info-text-selector";
import { PaddleOcrPageTextReader } from "@/server/contexts/research-fund/infrastructure/ocr/paddle-ocr-page-text-reader";
import { PdfiumDocumentRasterCodec } from "@/server/contexts/research-fund/infrastructure/raster/pdfium-document-raster-codec";

const describeIntegration = process.env.INTEGRATION_TEST === "true" ? describe : describe.skip;

const FIXTURE = join(process.cwd(), "tests/data/research-fund/masking-dummy-receipts.pdf");
const OUTPUT = join(process.cwd(), "../data/integration-output/receipt-masking/masked-dummy-receipts.pdf");

const PERSONAL_INFO = [
  "09098765432",
  "1760099",
  "みどり台9876",
  "コーポ架空",
  "08024681357",
  "2310099",
  "さくら坂54321",
];

function normalize(text: string): string {
  return text.normalize("NFKC").replace(/[\s\-‐‑–—−]/g, "");
}

async function extractText(pdf: Uint8Array): Promise<{ pageCount: number; text: string }> {
  const library = await PDFiumLibrary.init();
  const document = await library.loadDocument(pdf);
  const text = [...document.pages()].map((page) => page.getText()).join("\n");
  const pageCount = document.getPageCount();
  document.destroy();
  library.destroy();
  return { pageCount, text };
}

describeIntegration("ReceiptMaskingService（実際の LLM API）", () => {
  let input: Uint8Array;
  let output: Uint8Array;

  beforeAll(async () => {
    input = new Uint8Array(await readFile(FIXTURE));
    const service = new ReceiptMaskingService(
      new PdfiumDocumentRasterCodec(),
      new PaddleOcrPageTextReader(),
      new VercelAIPersonalInfoTextSelector(),
      new VercelAIPersonalInfoRegionDetector(),
    );
    output = (await service.mask({ bytes: input, mime: "application/pdf" })).bytes;
    await mkdir(dirname(OUTPUT), { recursive: true });
    await writeFile(OUTPUT, output);
  }, 300_000);

  it("出力の PDF のページ数は入力と同じ", async () => {
    expect((await extractText(output)).pageCount).toBe((await extractText(input)).pageCount);
  });

  it("入力からはダミーの個人情報を抽出できるが、出力からは抽出できない", async () => {
    const before = normalize((await extractText(input)).text);
    for (const value of PERSONAL_INFO) expect(before).toContain(value);

    const after = normalize((await extractText(output)).text);
    for (const value of PERSONAL_INFO) expect(after).not.toContain(value);
  });
});

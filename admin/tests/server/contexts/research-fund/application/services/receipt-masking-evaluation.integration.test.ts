import { config } from "dotenv";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

config({ path: join(process.cwd(), ".env.local") });

import { ReceiptMaskingService } from "@/server/contexts/research-fund/application/services/receipt-masking-service";
import { VercelAIPersonalInfoRegionDetector } from "@/server/contexts/research-fund/infrastructure/llm/vercel-ai-personal-info-region-detector";
import { VercelAIPersonalInfoTextSelector } from "@/server/contexts/research-fund/infrastructure/llm/vercel-ai-personal-info-text-selector";
import { PaddleOcrPageTextReader } from "@/server/contexts/research-fund/infrastructure/ocr/paddle-ocr-page-text-reader";
import { PdfiumDocumentRasterCodec } from "@/server/contexts/research-fund/infrastructure/raster/pdfium-document-raster-codec";
import { judgeMasking } from "../../../../../support/masking-evaluation/judge";
import {
  type Attempt,
  type DocumentResult,
  formatDocumentResult,
  formatReport,
  hasFailure,
  parseRepeat,
} from "../../../../../support/masking-evaluation/report";
import {
  loadTruthDocuments,
  readFixture,
  type TruthDocument,
} from "../../../../../support/masking-evaluation/truth";
import { withTimeout } from "../../../../../support/masking-evaluation/with-timeout";

const describeIntegration = process.env.INTEGRATION_TEST === "true" ? describe : describe.skip;
const REPEAT = parseRepeat(process.env.MASKING_EVALUATION_REPEAT);
const OUTPUT_DIR = join(process.cwd(), "../data/integration-output/receipt-masking/evaluation");
const ATTEMPT_TIMEOUT_MS = 600_000;
const ATTEMPT_MARGIN_MS = 60_000;

describeIntegration("領収書のマスクの漏れと塗りすぎ（実際の LLM API）", () => {
  const results: DocumentResult[] = [];
  const service = new ReceiptMaskingService(
    new PdfiumDocumentRasterCodec(),
    new PaddleOcrPageTextReader(),
    new VercelAIPersonalInfoTextSelector(),
    new VercelAIPersonalInfoRegionDetector(),
  );

  async function attempt(document: TruthDocument, number: number): Promise<Attempt> {
    try {
      const masked = await withTimeout(
        service.mask({ bytes: readFixture(document), mime: document.mime }),
        ATTEMPT_TIMEOUT_MS,
      );
      writeFileSync(join(OUTPUT_DIR, `${document.id}-${number}.pdf`), masked.bytes);
      return { findings: judgeMasking(document, masked.regions) };
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
  }

  beforeAll(() => {
    rmSync(OUTPUT_DIR, { recursive: true, force: true });
    mkdirSync(OUTPUT_DIR, { recursive: true });
  });

  afterAll(() => {
    if (results.length === 0) return;
    const report = formatReport(results);
    writeFileSync(join(OUTPUT_DIR, "report.md"), report);
    process.stdout.write(`\n${report}\n`);
  });

  it.each(loadTruthDocuments().map((document) => [document.id, document] as const))(
    "%s に漏れも塗りすぎも無い",
    async (_id, document) => {
      const attempts: Attempt[] = [];
      const result: DocumentResult = { id: document.id, title: document.title, attempts };
      results.push(result);
      for (let number = 1; number <= REPEAT; number += 1)
        attempts.push(await attempt(document, number));
      if (hasFailure(result)) throw new Error(formatDocumentResult(result));
    },
    (ATTEMPT_TIMEOUT_MS + ATTEMPT_MARGIN_MS) * REPEAT,
  );
});

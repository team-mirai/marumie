import "server-only";
import { paintMaskingLabels } from "@/server/contexts/research-fund/application/services/masking-label-painter";
import type { DocumentMime } from "@/server/contexts/research-fund/domain/models/document-format";
import { DocumentMaskingPolicy } from "@/server/contexts/research-fund/domain/models/document-masking";
import {
  type DocumentMaskingRegion,
  DocumentMaskingRegionPolicy,
  type LabeledMaskingRegion,
  type MaskingRegion,
  mergeMaskingRegions,
  type RasterImage,
} from "@/server/contexts/research-fund/domain/models/masking-region";
import {
  type PageText,
  PageTextPolicy,
} from "@/server/contexts/research-fund/domain/models/page-text";
import type {
  DocumentRasterCodec,
  RasterDocument,
} from "@/server/contexts/research-fund/domain/repositories/document-raster-codec.interface";
import type { PageTextReader } from "@/server/contexts/research-fund/domain/repositories/page-text-reader.interface";
import type { PersonalInfoRegionDetector } from "@/server/contexts/research-fund/domain/repositories/personal-info-region-detector.interface";
import type { PersonalInfoTextSelector } from "@/server/contexts/research-fund/domain/repositories/personal-info-text-selector.interface";
import {
  locateMaskingTargets,
  type MaskingTarget,
} from "@/server/contexts/research-fund/domain/services/masking-target-locator";
import { findRuleMaskingTargets } from "@/server/contexts/research-fund/domain/services/personal-info-masking-rules";
import { findRepeatedNumberTargets } from "@/server/contexts/research-fund/domain/services/repeated-number-finder";

// why: LLM の API は、長辺か画像トークン数（28 × 28 画素で 1 トークン）が上限を超えた画像を縮小し、返る座標がずれる。標準解像度のモデルに切り替えても収まる値にする
const DETECTION_MAX_EDGE = 1568;
const DETECTION_MAX_TOKENS = 1568;
const DETECTION_PATCH = 28;
// why: LLM が答える座標は行がずれることがあるので、広めに塗る（#2234）
const FALLBACK_PADDING_RATIO = 0.012;

export class MaskingPageLimitError extends Error {
  constructor(
    readonly pageCount: number,
    reason: string,
  ) {
    super(reason);
  }
}

interface AnalyzedPage {
  text: PageText;
  size: { width: number; height: number };
  targets: MaskingTarget[];
  regions: LabeledMaskingRegion[];
}

export class ReceiptMaskingService {
  constructor(
    private readonly codec: DocumentRasterCodec,
    private readonly reader: PageTextReader,
    private readonly selector: PersonalInfoTextSelector,
    private readonly fallbackDetector: PersonalInfoRegionDetector,
  ) {}

  async mask(document: {
    bytes: Uint8Array;
    mime: DocumentMime;
    instruction?: string | null;
  }): Promise<{ bytes: Uint8Array; mime: "application/pdf"; regions: DocumentMaskingRegion[] }> {
    const source = await this.codec.open(document);
    try {
      const pageLimit = DocumentMaskingPolicy.pageLimitRejection(source.pageCount);
      if (pageLimit !== null) throw new MaskingPageLimitError(source.pageCount, pageLimit);
      const instruction = document.instruction ?? null;
      const pages: AnalyzedPage[] = [];
      for (let index = 0; index < source.pageCount; index += 1)
        pages.push(await this.analyzePage(source, index, instruction));
      const hidden = pages.flatMap((page) => page.targets);
      const masked = pages.map(({ text, size, regions }) =>
        mergeMaskingRegions(
          regions,
          locateMaskingTargets(text, findRepeatedNumberTargets(text, hidden), size).regions,
        ),
      );
      return {
        bytes: await this.paint(source, masked),
        mime: "application/pdf",
        regions: masked.flatMap((regions, index) =>
          regions.map((region) =>
            DocumentMaskingRegionPolicy.fromPageImage(region, pages[index].size, index),
          ),
        ),
      };
    } finally {
      source.close();
    }
  }

  private async analyzePage(
    source: RasterDocument,
    index: number,
    instruction: string | null,
  ): Promise<AnalyzedPage> {
    const page = await source.renderPage(index);
    const text = await this.readText(source, page, index);
    const preview = this.codec.shrink(page, detectionMaxEdge(page));
    const jpeg = this.codec.toJpeg(preview);
    const size = { width: page.width, height: page.height };
    return await withPageError(index, async () => {
      const selected = await this.selector.select({
        jpeg,
        lines: text.lines.map((line) => PageTextPolicy.lineText(line)),
        instruction,
      });
      const targets = [...findRuleMaskingTargets(text), ...selected];
      const located = locateMaskingTargets(text, targets, page);
      if (located.unresolved.length === 0) return { text, size, targets, regions: located.regions };
      const fallback = await this.fallbackDetector.detect({
        jpeg,
        width: preview.width,
        height: preview.height,
        instruction,
      });
      const regions = [
        ...located.regions,
        ...toPageRegions(fallback, preview, page, FALLBACK_PADDING_RATIO),
      ];
      return { text, size, targets, regions };
    });
  }

  // why: ページ画像は 1 枚で数十 MB になるので、全ページの判定が終わるまで持たずに描き直す
  private async paint(
    source: RasterDocument,
    regions: LabeledMaskingRegion[][],
  ): Promise<Uint8Array> {
    const pdf = await this.codec.createImagePdf();
    for (let index = 0; index < source.pageCount; index += 1) {
      const page = await source.renderPage(index);
      fillRegions(page, regions[index]);
      paintMaskingLabels(page, regions[index]);
      await pdf.addPage(page);
    }
    return await pdf.save();
  }

  private async readText(
    source: RasterDocument,
    page: RasterImage,
    index: number,
  ): Promise<PageText> {
    return await readPageText(this.reader, source, page, index);
  }
}

export async function readPageText(
  reader: PageTextReader,
  source: RasterDocument,
  page: RasterImage,
  index: number,
): Promise<PageText> {
  const embedded = await source.readEmbeddedText(index);
  if (PageTextPolicy.isEmbeddedTextUsable(embedded)) return embedded;
  try {
    return await reader.read(page);
  } catch (error) {
    throw new Error(`Failed to read text on page ${index + 1}: ${errorMessage(error)}`);
  }
}

async function withPageError<T>(index: number, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    throw new Error(`Failed to detect personal info on page ${index + 1}: ${errorMessage(error)}`);
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function detectionMaxEdge(page: { width: number; height: number }): number {
  const longEdge = Math.max(page.width, page.height);
  let edge = Math.min(DETECTION_MAX_EDGE, longEdge);
  while (edge > DETECTION_PATCH) {
    const ratio = edge / longEdge;
    const width = Math.max(1, Math.round(page.width * ratio));
    const height = Math.max(1, Math.round(page.height * ratio));
    const tokens = Math.ceil(width / DETECTION_PATCH) * Math.ceil(height / DETECTION_PATCH);
    if (tokens <= DETECTION_MAX_TOKENS) break;
    edge -= 1;
  }
  return edge;
}

export function toPageRegions<T extends MaskingRegion>(
  regions: T[],
  from: { width: number; height: number },
  to: { width: number; height: number },
  paddingRatio: number,
): T[] {
  const scaleX = to.width / from.width;
  const scaleY = to.height / from.height;
  const padding = Math.ceil(Math.max(to.width, to.height) * paddingRatio);
  return regions.flatMap((region) => {
    const left = Math.max(0, Math.floor(region.x * scaleX) - padding);
    const top = Math.max(0, Math.floor(region.y * scaleY) - padding);
    const right = Math.min(to.width, Math.ceil((region.x + region.width) * scaleX) + padding);
    const bottom = Math.min(to.height, Math.ceil((region.y + region.height) * scaleY) + padding);
    if (right <= left || bottom <= top) return [];
    return [{ ...region, x: left, y: top, width: right - left, height: bottom - top }];
  });
}

export function fillRegions(image: RasterImage, regions: MaskingRegion[]): void {
  const { rgba } = image;
  for (const region of regions) {
    for (let y = region.y; y < region.y + region.height; y += 1) {
      const rowStart = (y * image.width + region.x) * 4;
      for (let i = 0; i < region.width; i += 1) {
        const offset = rowStart + i * 4;
        rgba[offset] = 0;
        rgba[offset + 1] = 0;
        rgba[offset + 2] = 0;
        rgba[offset + 3] = 255;
      }
    }
  }
}

import "server-only";
import { paintMaskingLabels } from "@/server/contexts/research-fund/application/services/masking-label-painter";
import {
  detectionMaxEdge,
  fillRegions,
  MaskingPageLimitError,
  readPageText,
} from "@/server/contexts/research-fund/application/services/receipt-masking-service";
import type { DocumentMime } from "@/server/contexts/research-fund/domain/models/document-format";
import { DocumentMaskingPolicy } from "@/server/contexts/research-fund/domain/models/document-masking";
import {
  type DocumentMaskingRegion,
  DocumentMaskingRegionPolicy,
  type RasterImage,
} from "@/server/contexts/research-fund/domain/models/masking-region";
import { PageTextPolicy } from "@/server/contexts/research-fund/domain/models/page-text";
import {
  type MaskingRequestPageStatus,
  type MaskingRevisionChange,
  type MaskingRevisionEdits,
  MaskingRevisionPolicy,
} from "@/server/contexts/research-fund/domain/models/masking-revision";
import type {
  DocumentRasterCodec,
  RasterDocument,
} from "@/server/contexts/research-fund/domain/repositories/document-raster-codec.interface";
import type { MaskingRevisionAdvisor } from "@/server/contexts/research-fund/domain/repositories/masking-revision-advisor.interface";
import type { PageTextReader } from "@/server/contexts/research-fund/domain/repositories/page-text-reader.interface";
import { locateMaskingOccurrence } from "@/server/contexts/research-fund/domain/services/masking-target-locator";

type RevisedReceipt =
  | {
      kind: "applied";
      bytes: Uint8Array;
      mime: "application/pdf";
      regions: DocumentMaskingRegion[];
      changes: MaskingRevisionChange[];
    }
  | { kind: "unresolved" };

interface PageEdits extends Omit<MaskingRevisionEdits, "requests"> {
  statuses: MaskingRequestPageStatus[];
}

export class ReceiptMaskingRevisionService {
  constructor(
    private readonly codec: DocumentRasterCodec,
    private readonly reader: PageTextReader,
    private readonly advisor: MaskingRevisionAdvisor,
  ) {}

  async revise(document: {
    bytes: Uint8Array;
    mime: DocumentMime;
    regions: DocumentMaskingRegion[];
    instruction: string;
  }): Promise<RevisedReceipt> {
    const source = await this.codec.open(document);
    try {
      const pageLimit = DocumentMaskingPolicy.pageLimitRejection(source.pageCount);
      if (pageLimit !== null) throw new MaskingPageLimitError(source.pageCount, pageLimit);
      const requests = await this.advisor.splitRequests(document.instruction);
      if (requests.length === 0) return { kind: "unresolved" };
      const edits: MaskingRevisionEdits = {
        unmask: [],
        mask: [],
        requests: requests.map(() => []),
      };
      for (let index = 0; index < source.pageCount; index += 1) {
        const page = await source.renderPage(index);
        const pageEdits = await withPageError(index, () =>
          this.decidePage(source, page, index, document.regions, document.instruction, requests),
        );
        edits.unmask.push(...pageEdits.unmask);
        edits.mask.push(...pageEdits.mask);
        edits.requests.forEach((pages, request) => {
          pages.push(pageEdits.statuses[request]);
        });
      }
      const revised = MaskingRevisionPolicy.apply(document.regions, edits);
      if (revised.kind === "unresolved") return revised;
      return {
        kind: "applied",
        bytes: await this.paint(source, revised.regions),
        mime: "application/pdf",
        regions: revised.regions,
        changes: revised.changes,
      };
    } finally {
      source.close();
    }
  }

  private async decidePage(
    source: RasterDocument,
    page: RasterImage,
    index: number,
    regions: readonly DocumentMaskingRegion[],
    instruction: string,
    requests: string[],
  ): Promise<PageEdits> {
    const text = await readPageText(this.reader, source, page, index);
    const edge = detectionMaxEdge(page);
    const original = this.codec.shrink(page, edge);
    const masked = this.codec.shrink(paintRegions(copyOf(page), regions, index), edge);
    const onPage = regions.flatMap((region, regionIndex) => {
      if (region.page !== index + 1) return [];
      const located = DocumentMaskingRegionPolicy.toPageImage(region, original);
      return located === null ? [] : [{ ...located, id: regionIndex + 1 }];
    });
    const answer = await this.advisor.advise({
      original: this.codec.toJpeg(original),
      masked: this.codec.toJpeg(masked),
      width: original.width,
      height: original.height,
      pageNumber: index + 1,
      pageCount: source.pageCount,
      lines: text.lines.map((line) => PageTextPolicy.lineText(line)),
      regions: onPage,
      instruction,
      requests,
    });
    const edits: PageEdits = {
      unmask: [],
      mask: [],
      statuses: MaskingRevisionPolicy.pageStatuses(
        requests.length,
        answer.requests,
        [...answer.unmask, ...answer.mask].map(({ requestIndex }) => requestIndex),
      ),
    };
    for (const { id, item } of answer.unmask) {
      const known = onPage.some((region) => region.id === id);
      edits.unmask.push({ regionIndex: known ? id - 1 : -1, item });
    }
    for (const { requestIndex, item, ...target } of answer.mask) {
      const located = locateMaskingOccurrence(text, target, page);
      if (located.length === 0) {
        edits.statuses[requestIndex] = "unresolved";
        continue;
      }
      edits.mask.push(
        ...located.map((region) => ({
          region: DocumentMaskingRegionPolicy.fromPageImage(region, page, index),
          item,
        })),
      );
    }
    return edits;
  }

  private async paint(
    source: RasterDocument,
    regions: readonly DocumentMaskingRegion[],
  ): Promise<Uint8Array> {
    const pdf = await this.codec.createImagePdf();
    for (let index = 0; index < source.pageCount; index += 1) {
      const page = await source.renderPage(index);
      await pdf.addPage(paintRegions(page, regions, index));
    }
    return await pdf.save();
  }
}

function copyOf(image: RasterImage): RasterImage {
  return { width: image.width, height: image.height, rgba: new Uint8Array(image.rgba) };
}

function paintRegions(
  image: RasterImage,
  regions: readonly DocumentMaskingRegion[],
  index: number,
): RasterImage {
  const onPage = DocumentMaskingRegionPolicy.onPage(regions, index, image);
  fillRegions(image, onPage);
  paintMaskingLabels(image, onPage);
  return image;
}

async function withPageError<T>(index: number, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to revise masking on page ${index + 1}: ${message}`);
  }
}

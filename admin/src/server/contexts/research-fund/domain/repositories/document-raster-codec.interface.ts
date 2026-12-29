import type { DocumentMime } from "@/server/contexts/research-fund/domain/models/document-format";
import type { RasterImage } from "@/server/contexts/research-fund/domain/models/masking-region";
import type { PageText } from "@/server/contexts/research-fund/domain/models/page-text";

export interface RasterDocument {
  readonly pageCount: number;
  renderPage(index: number, maxEdge?: number): Promise<RasterImage>;
  readEmbeddedText(index: number): Promise<PageText>;
  close(): void;
}

export interface ImagePdfWriter {
  addPage(image: RasterImage): Promise<void>;
  save(): Promise<Uint8Array>;
}

export interface DocumentRasterCodec {
  open(document: { bytes: Uint8Array; mime: DocumentMime }): Promise<RasterDocument>;
  shrink(image: RasterImage, maxEdge: number): RasterImage;
  toJpeg(image: RasterImage): Uint8Array;
  createImagePdf(): Promise<ImagePdfWriter>;
}

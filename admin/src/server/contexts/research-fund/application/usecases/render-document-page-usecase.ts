import "server-only";
import { ResearchFundDocument } from "@/server/contexts/research-fund/domain/models/document";
import { DocumentFormat } from "@/server/contexts/research-fund/domain/models/document-format";
import { DocumentImageVersion } from "@/server/contexts/research-fund/domain/models/document-image-version";
import { MaskingReview } from "@/server/contexts/research-fund/domain/models/masking-review";
import type { DocumentMaskingRepository } from "@/server/contexts/research-fund/domain/repositories/document-masking-repository.interface";
import type { DocumentRasterCodec } from "@/server/contexts/research-fund/domain/repositories/document-raster-codec.interface";
import type { DocumentStorage } from "@/server/contexts/research-fund/domain/repositories/document-storage.interface";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

// why: Vercel の関数が返せる本文は 4.5MB までなので、JPEG がそれに収まる大きさにする
const VIEW_MAX_EDGE = 2000;
const THUMBNAIL_MAX_EDGE = 320;

interface RenderedDocumentPage {
  jpeg: Uint8Array;
  pageCount: number;
}

export class RenderDocumentPageUsecase {
  constructor(
    private repository: DocumentMaskingRepository,
    private storage: DocumentStorage,
    private codec: DocumentRasterCodec,
  ) {}

  async execute(input: {
    bookId: string;
    documentId: string;
    version: "original" | "masked";
    imageVersion: string;
    page: number;
    thumbnail: boolean;
  }): Promise<ResearchFundResult<RenderedDocumentPage>> {
    for (const result of [
      ResearchFundDocument.validateId(input.bookId),
      ResearchFundDocument.validateId(input.documentId),
    ]) {
      if (result.status === "invalid") return result;
    }
    const images = await this.repository.findImages(input.bookId, input.documentId);
    if (!images) return notFound("書類が見つかりません");
    if (DocumentImageVersion.of(images) !== input.imageVersion)
      return MaskingReview.imagesReplaced();
    const source =
      input.version === "original"
        ? { key: images.storageKey, mime: images.mime }
        : { key: images.maskedKey, mime: "application/pdf" };
    if (source.key === null) return notFound("公開領収書はまだありません");
    const mime = DocumentFormat.validate(source.mime, "masking");
    if (mime.status === "invalid") return mime;
    const file = await this.storage.download(source.key);
    if (file.status === "invalid") return file;
    const document = await this.codec.open({ bytes: file.value, mime: mime.value });
    try {
      const { pageCount } = document;
      if (!Number.isInteger(input.page) || input.page < 1 || input.page > pageCount)
        return invalidResearchFundResult(
          "page",
          RF_ERROR_CODES.DOCUMENT_PAGE_NOT_FOUND,
          "ページが見つかりません",
        );
      const maxEdge = input.thumbnail ? THUMBNAIL_MAX_EDGE : VIEW_MAX_EDGE;
      const image = await document.renderPage(input.page - 1, maxEdge);
      return { status: "valid", value: { jpeg: this.codec.toJpeg(image), pageCount } };
    } finally {
      document.close();
    }
  }
}

function notFound(message: string): ResearchFundResult<never> {
  return invalidResearchFundResult("documentId", RF_ERROR_CODES.DOCUMENT_NOT_FOUND, message);
}

import "server-only";
import { ResearchFundDocument } from "@/server/contexts/research-fund/domain/models/document";
import { DocumentImageVersion } from "@/server/contexts/research-fund/domain/models/document-image-version";
import { MaskingReview } from "@/server/contexts/research-fund/domain/models/masking-review";
import type { DocumentMaskingRepository } from "@/server/contexts/research-fund/domain/repositories/document-masking-repository.interface";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

export class ConfirmDocumentMaskingUsecase {
  constructor(private repository: DocumentMaskingRepository) {}

  async execute(input: {
    bookId: string;
    documentId: string;
    imageVersion: string;
    userId: string;
    now?: Date;
  }): Promise<ResearchFundResult<undefined>> {
    for (const result of [
      ResearchFundDocument.validateId(input.bookId),
      ResearchFundDocument.validateId(input.documentId),
    ]) {
      if (result.status === "invalid") return result;
    }
    const images = await this.repository.findImages(input.bookId, input.documentId);
    if (!images)
      return invalidResearchFundResult(
        "documentId",
        RF_ERROR_CODES.DOCUMENT_NOT_FOUND,
        "書類が見つかりません",
      );
    const accepted = MaskingReview.validateConfirm(
      {
        status: images.status,
        hasMaskedVersion: images.maskedKey !== null,
        imageVersion: DocumentImageVersion.of(images),
      },
      input.imageVersion,
    );
    if (accepted.status === "invalid") return accepted;
    const confirmed = await this.repository.confirm({
      bookId: input.bookId,
      documentId: input.documentId,
      images,
      userId: input.userId,
      confirmedAt: input.now ?? new Date(),
    });
    return confirmed ? { status: "valid", value: undefined } : MaskingReview.imagesReplaced();
  }
}

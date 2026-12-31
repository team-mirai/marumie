import "server-only";
import { ResearchFundDocument } from "@/server/contexts/research-fund/domain/models/document";
import { DocumentImageVersion } from "@/server/contexts/research-fund/domain/models/document-image-version";
import { DocumentMaskingPolicy } from "@/server/contexts/research-fund/domain/models/document-masking";
import { MaskingReview } from "@/server/contexts/research-fund/domain/models/masking-review";
import { MaskingRevisionPolicy } from "@/server/contexts/research-fund/domain/models/masking-revision";
import type {
  DocumentImages,
  DocumentMaskingRepository,
} from "@/server/contexts/research-fund/domain/repositories/document-masking-repository.interface";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

export class RequestDocumentMaskingRevisionUsecase {
  constructor(private repository: DocumentMaskingRepository) {}

  async execute(input: {
    bookId: string;
    documentId: string;
    imageVersion: string;
    instruction: string;
  }): Promise<ResearchFundResult<undefined>> {
    for (const result of [
      ResearchFundDocument.validateId(input.bookId),
      ResearchFundDocument.validateId(input.documentId),
    ]) {
      if (result.status === "invalid") return result;
    }
    const instruction = MaskingRevisionPolicy.validateInstruction(input.instruction);
    if (instruction.status === "invalid") return instruction;
    const document = await this.repository.findRevisable(input.bookId, input.documentId);
    if (!document) return documentNotFound();
    const accepted = MaskingRevisionPolicy.validateRequest(
      {
        status: document.images.status,
        hasMaskedVersion: document.images.maskedKey !== null,
        hasRegions: document.hasRegions,
        imageVersion: DocumentImageVersion.of(document.images),
      },
      input.imageVersion,
    );
    if (accepted.status === "invalid") return accepted;
    if (instruction.value === null)
      return await this.recreate(input.bookId, input.documentId, document.images);
    const requested = await this.repository.requestRevision({
      bookId: input.bookId,
      documentId: input.documentId,
      images: document.images,
      revision: MaskingRevisionPolicy.requested(instruction.value),
    });
    return requested ? { status: "valid", value: undefined } : MaskingReview.imagesReplaced();
  }

  private async recreate(
    bookId: string,
    documentId: string,
    images: DocumentImages,
  ): Promise<ResearchFundResult<undefined>> {
    const outcome = await this.repository.request(
      bookId,
      documentId,
      null,
      [DocumentMaskingPolicy.publishableStatus],
      images,
    );
    if (outcome === null) return documentNotFound();
    return outcome.requested
      ? { status: "valid", value: undefined }
      : MaskingReview.recreationConflict(outcome.status);
  }
}

function documentNotFound(): ResearchFundResult<never> {
  return invalidResearchFundResult(
    "documentId",
    RF_ERROR_CODES.DOCUMENT_NOT_FOUND,
    "書類が見つかりません",
  );
}

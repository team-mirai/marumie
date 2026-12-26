import "server-only";
import { ResearchFundDocument } from "@/server/contexts/research-fund/domain/models/document";
import { DocumentMaskingPolicy } from "@/server/contexts/research-fund/domain/models/document-masking";
import type { DocumentMaskingRepository } from "@/server/contexts/research-fund/domain/repositories/document-masking-repository.interface";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

const REQUEST_ATTEMPTS = 3;

export class RequestDocumentMaskingUsecase {
  constructor(private repository: DocumentMaskingRepository) {}

  async execute(input: {
    bookId: string;
    documentId: string;
    instruction?: string | null;
  }): Promise<ResearchFundResult<undefined>> {
    for (const result of [
      ResearchFundDocument.validateId(input.bookId),
      ResearchFundDocument.validateId(input.documentId),
    ]) {
      if (result.status === "invalid") return result;
    }
    const instruction = DocumentMaskingPolicy.validateInstruction(input.instruction);
    if (instruction.status === "invalid") return instruction;
    for (let attempt = 0; attempt < REQUEST_ATTEMPTS; attempt += 1) {
      const outcome = await this.repository.request(
        input.bookId,
        input.documentId,
        instruction.value,
        DocumentMaskingPolicy.requestableStatuses,
      );
      if (outcome === null)
        return invalidResearchFundResult(
          "documentId",
          RF_ERROR_CODES.DOCUMENT_NOT_FOUND,
          "書類が見つかりません",
        );
      if (outcome.requested) return { status: "valid", value: undefined };
      const rejection = DocumentMaskingPolicy.validateRequest(outcome.status);
      if (rejection.status === "invalid") return rejection;
    }
    throw new Error("Document masking status kept changing while requesting");
  }
}

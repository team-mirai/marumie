import "server-only";
import { ResearchFundDocument } from "@/server/contexts/research-fund/domain/models/document";
import { DocumentFormat } from "@/server/contexts/research-fund/domain/models/document-format";
import type { ExtractedReceipt } from "@/server/contexts/research-fund/domain/models/extracted-receipt";
import { normalizePromptBody } from "@/server/contexts/research-fund/domain/models/prompt";
import type { DocumentRepository } from "@/server/contexts/research-fund/domain/repositories/document-repository.interface";
import type { DocumentStorage } from "@/server/contexts/research-fund/domain/repositories/document-storage.interface";
import type { ReceiptExtractionGateway } from "@/server/contexts/research-fund/domain/repositories/receipt-extraction-gateway.interface";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

export class TestPromptUsecase {
  constructor(
    private documentRepository: DocumentRepository,
    private storage: DocumentStorage,
    private gateway: ReceiptExtractionGateway,
  ) {}

  async execute(input: {
    bookId: string;
    documentId: string;
    officePrompt: unknown;
  }): Promise<ResearchFundResult<ExtractedReceipt>> {
    for (const result of [
      ResearchFundDocument.validateId(input.bookId),
      ResearchFundDocument.validateId(input.documentId),
    ]) {
      if (result.status === "invalid") return result;
    }
    const officePrompt = normalizePromptBody(input.officePrompt);

    const document = await this.documentRepository.findById(input.bookId, input.documentId);
    if (!document) {
      return invalidResearchFundResult(
        "documentId",
        RF_ERROR_CODES.DOCUMENT_NOT_FOUND,
        "書類が見つかりません",
      );
    }
    const mime = DocumentFormat.validate(document.mime, "extraction");
    if (mime.status === "invalid") return mime;
    const bytes = await this.storage.download(document.storageKey);
    if (bytes.status === "invalid") return bytes;

    return await this.gateway.extract({
      document: { bytes: bytes.value, mime: mime.value },
      officePrompt,
    });
  }
}

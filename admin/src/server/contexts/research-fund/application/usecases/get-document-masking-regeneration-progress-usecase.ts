import "server-only";
import {
  DocumentMaskingPolicy,
  type DocumentMaskingRegenerationProgress,
} from "@/server/contexts/research-fund/domain/models/document-masking";
import type { DocumentMaskingRepository } from "@/server/contexts/research-fund/domain/repositories/document-masking-repository.interface";

export class GetDocumentMaskingRegenerationProgressUsecase {
  constructor(private repository: DocumentMaskingRepository) {}

  async execute(): Promise<DocumentMaskingRegenerationProgress> {
    return DocumentMaskingPolicy.regenerationProgress(await this.repository.countByStatus());
  }
}

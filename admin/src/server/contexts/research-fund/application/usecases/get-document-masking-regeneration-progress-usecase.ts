import "server-only";
import {
  DocumentMaskingPolicy,
  type DocumentMaskingRegenerationProgress,
} from "@/server/contexts/research-fund/domain/models/document-masking";
import type { DocumentMaskingRepository } from "@/server/contexts/research-fund/domain/repositories/document-masking-repository.interface";

export class GetDocumentMaskingRegenerationProgressUsecase {
  constructor(private repository: DocumentMaskingRepository) {}

  async execute(): Promise<DocumentMaskingRegenerationProgress> {
    const [counts, confirmedCount] = await Promise.all([
      this.repository.countByStatus(),
      this.repository.countConfirmed(DocumentMaskingPolicy.bulkRegenerationStatuses),
    ]);
    return DocumentMaskingPolicy.regenerationProgress(counts, confirmedCount);
  }
}

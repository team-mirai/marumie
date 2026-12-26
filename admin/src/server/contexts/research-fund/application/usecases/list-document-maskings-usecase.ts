import "server-only";
import type { DocumentMasking } from "@/server/contexts/research-fund/domain/models/document-masking";
import type { DocumentMaskingRepository } from "@/server/contexts/research-fund/domain/repositories/document-masking-repository.interface";

export class ListDocumentMaskingsUsecase {
  constructor(private repository: DocumentMaskingRepository) {}

  async execute(bookId: string): Promise<Record<string, DocumentMasking>> {
    const maskings = await this.repository.listByBook(bookId);
    return Object.fromEntries(maskings.map((masking) => [masking.documentId, masking]));
  }
}

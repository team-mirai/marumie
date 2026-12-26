import "server-only";
import {
  claimUploadedDocument,
  validateDocumentUpload,
} from "@/server/contexts/research-fund/application/services/claim-uploaded-document";
import { acceptJournalEntry } from "@/server/contexts/research-fund/application/services/journal-review-targets";
import type {
  DocumentUpload,
  DocumentUploadOwner,
} from "@/server/contexts/research-fund/domain/models/document-upload";
import { JournalOperation } from "@/server/contexts/research-fund/domain/models/journal-operation";
import { JournalReviewError } from "@/server/contexts/research-fund/domain/models/journal-review";
import type { DocumentStorage } from "@/server/contexts/research-fund/domain/repositories/document-storage.interface";
import type { DocumentUploadStorage } from "@/server/contexts/research-fund/domain/repositories/document-upload-storage.interface";
import type { JournalReviewRepository } from "@/server/contexts/research-fund/domain/repositories/journal-review-repository.interface";

export class AttachJournalDocumentUsecase {
  constructor(
    private repository: JournalReviewRepository,
    private storage: DocumentStorage & DocumentUploadStorage,
  ) {}

  async execute(
    bookId: string,
    id: string,
    updatedAt: string,
    upload: DocumentUpload,
    owner: DocumentUploadOwner,
  ): Promise<void> {
    const validation = validateDocumentUpload(upload, owner);
    if (validation.status === "invalid") throw new JournalReviewError(validation.errors[0].message);
    const entry = await acceptJournalEntry(
      this.repository,
      bookId,
      id,
      updatedAt,
      JournalOperation.attachDocument,
    );
    const claimed = await claimUploadedDocument(this.storage, upload);
    if (claimed.status === "invalid") throw new JournalReviewError(claimed.errors[0].message);
    try {
      await this.repository.attachDocument(bookId, entry, claimed.value);
    } catch (error) {
      try {
        await this.storage.remove(claimed.value.storageKey);
      } catch (cleanupError) {
        throw new AggregateError(
          [error, cleanupError],
          "領収書の紐づけとアップロード済み原本の削除に失敗しました",
        );
      }
      throw error;
    }
  }
}

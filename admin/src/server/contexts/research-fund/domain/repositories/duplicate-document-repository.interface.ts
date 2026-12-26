import type { ScannedDocument } from "@/server/contexts/research-fund/domain/models/duplicate-document";

export interface DuplicateDocumentRepository {
  listScannedDocuments(bookId: string): Promise<ScannedDocument[]>;
}

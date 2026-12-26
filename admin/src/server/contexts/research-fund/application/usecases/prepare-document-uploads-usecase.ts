import "server-only";
import {
  DocumentUploadKey,
  type DocumentUploadOwner,
} from "@/server/contexts/research-fund/domain/models/document-upload";
import { validateScanUpload } from "@/server/contexts/research-fund/domain/models/scan-batch";
import type {
  DocumentUploadStorage,
  DocumentUploadTarget,
} from "@/server/contexts/research-fund/domain/repositories/document-upload-storage.interface";
import type { ResearchFundResult } from "@/server/contexts/research-fund/domain/types/validation";

export class PrepareDocumentUploadsUsecase {
  constructor(private storage: DocumentUploadStorage) {}

  async execute(input: {
    owner: DocumentUploadOwner;
    files: { mime: string; size: number }[];
  }): Promise<ResearchFundResult<DocumentUploadTarget[]>> {
    const validation = validateScanUpload(input.files);
    if (validation.status === "invalid") return validation;
    const prefix = DocumentUploadKey.prefix(input.owner);
    const targets = await Promise.all(
      input.files.map(() => this.storage.createUploadTarget(prefix)),
    );
    return { status: "valid", value: targets };
  }
}

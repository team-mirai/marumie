import "server-only";
import {
  DocumentMaskingPolicy,
  type DocumentMaskingRegenerationProgress,
} from "@/server/contexts/research-fund/domain/models/document-masking";
import type { DocumentMaskingRepository } from "@/server/contexts/research-fund/domain/repositories/document-masking-repository.interface";

/**
 * 公開用の版の一括の作り直しの画面に出す件数（#2254）。
 * 実行前は対象の件数を、実行後は残りの件数と失敗した件数を、全議員室・全帳簿について返す
 */
export class GetDocumentMaskingRegenerationProgressUsecase {
  constructor(private repository: DocumentMaskingRepository) {}

  async execute(): Promise<DocumentMaskingRegenerationProgress> {
    return DocumentMaskingPolicy.regenerationProgress(await this.repository.countByStatus());
  }
}

import "server-only";
import { invalidateWebappCache } from "@/server/contexts/shared/application/services/invalidate-webapp-cache";
import type { DocumentMaskingRepository } from "@/server/contexts/research-fund/domain/repositories/document-masking-repository.interface";
import type { ICacheInvalidator } from "@/server/contexts/shared/domain/services/cache-invalidator.interface";

type ChangedReceipts = { bookId: string; documentId: string } | { regeneratedCount: number };

export class RefreshPublicReceiptsUsecase {
  constructor(
    private repository: DocumentMaskingRepository,
    private cacheInvalidator: ICacheInvalidator,
  ) {}

  async execute(changed: ChangedReceipts): Promise<string | null> {
    if ("regeneratedCount" in changed) {
      if (changed.regeneratedCount === 0) return null;
      return await invalidateWebappCache(this.cacheInvalidator);
    }
    let published: boolean;
    try {
      published = await this.repository.hasPublishedEntry(changed.bookId, changed.documentId);
    } catch {
      return "公開中の仕訳に使われているかを判定できませんでした";
    }
    if (!published) return null;
    return await invalidateWebappCache(this.cacheInvalidator);
  }
}

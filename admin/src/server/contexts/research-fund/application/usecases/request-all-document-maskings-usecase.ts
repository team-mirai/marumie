import "server-only";
import { DocumentMaskingPolicy } from "@/server/contexts/research-fund/domain/models/document-masking";
import type { DocumentMaskingQueue } from "@/server/contexts/research-fund/domain/repositories/document-masking-queue.interface";
import type { DocumentMaskingRepository } from "@/server/contexts/research-fund/domain/repositories/document-masking-repository.interface";

interface RequestAllDocumentMaskingsResult {
  requested: number;
  notified: number;
}

export class RequestAllDocumentMaskingsUsecase {
  constructor(
    private repository: DocumentMaskingRepository,
    private queue: DocumentMaskingQueue,
  ) {}

  async execute(): Promise<RequestAllDocumentMaskingsResult> {
    const requested = await this.repository.requestAll(
      DocumentMaskingPolicy.bulkRegenerationStatuses,
    );
    if (requested === 0 || !this.queue.enabled) return { requested, notified: 0 };

    let counts: { pending: number; running: number };
    try {
      counts = await this.repository.countUnfinished();
    } catch (error) {
      console.error("[document-masking] 一括の作り直しの依頼数を数えられませんでした", error);
      return { requested, notified: 0 };
    }
    const notified = Math.min(counts.pending, DocumentMaskingPolicy.claimableCount(counts.running));
    for (let i = 0; i < notified; i += 1) await this.queue.notify();
    return { requested, notified };
  }
}

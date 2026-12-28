import "server-only";
import { DocumentMaskingPolicy } from "@/server/contexts/research-fund/domain/models/document-masking";
import { MaskingRevisionPolicy } from "@/server/contexts/research-fund/domain/models/masking-revision";
import type { DocumentMaskingQueue } from "@/server/contexts/research-fund/domain/repositories/document-masking-queue.interface";
import type { DocumentMaskingRepository } from "@/server/contexts/research-fund/domain/repositories/document-masking-repository.interface";

interface RecoverDocumentMaskingResult {
  retried: number;
  failedStale: number;
  notified: number;
  processed: number;
  remaining: number;
}

export class RecoverDocumentMaskingUsecase {
  constructor(
    private repository: DocumentMaskingRepository,
    private queue: DocumentMaskingQueue,
    private process: { execute(): Promise<{ processed: number; remaining: number }> },
  ) {}

  async execute(now: Date = new Date()): Promise<RecoverDocumentMaskingResult> {
    const base = await this.releaseStalled(now);

    if (!this.queue.enabled) {
      let processed = 0;
      let remaining = 0;
      for (;;) {
        const result = await this.process.execute();
        remaining = result.remaining;
        if (result.processed === 0) break;
        processed += result.processed;
      }
      return { ...base, notified: 0, processed, remaining };
    }

    const counts = await this.repository.countUnfinished();
    const notified = Math.min(counts.pending, DocumentMaskingPolicy.claimableCount(counts.running));
    for (let i = 0; i < notified; i += 1) await this.queue.notify();
    return { ...base, notified, processed: 0, remaining: counts.pending + counts.running };
  }

  private async releaseStalled(now: Date): Promise<{ retried: number; failedStale: number }> {
    const stalled = await this.repository.findStalled(DocumentMaskingPolicy.staleBefore(now));
    let retried = 0;
    let failedStale = 0;
    for (const document of stalled) {
      if (document.revisionInstruction !== null) {
        const revision = MaskingRevisionPolicy.stalled(document.revisionInstruction);
        if (await this.repository.releaseRevision(document, revision)) failedStale += 1;
        continue;
      }
      const destination = DocumentMaskingPolicy.stalledDestination(document.error);
      if (!(await this.repository.release(document, destination))) continue;
      if (destination.status === "failed") failedStale += 1;
      else retried += 1;
    }
    return { retried, failedStale };
  }
}

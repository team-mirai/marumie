import "server-only";
import { ResearchFundDocument } from "@/server/contexts/research-fund/domain/models/document";
import { ScanJob } from "@/server/contexts/research-fund/domain/models/scan-job";
import type { ScanRepository } from "@/server/contexts/research-fund/domain/repositories/scan-repository.interface";
import type { ResearchFundResult } from "@/server/contexts/research-fund/domain/types/validation";

export class RetryScanJobUsecase {
  constructor(private scanRepository: ScanRepository) {}

  async execute(input: { bookId: string; jobId: string }): Promise<ResearchFundResult<undefined>> {
    for (const result of [
      ResearchFundDocument.validateId(input.bookId),
      ResearchFundDocument.validateId(input.jobId),
    ]) {
      if (result.status === "invalid") throw new Error(result.errors[0].message);
    }
    const retry = ScanJob.retry(await this.scanRepository.findJobStatus(input.bookId, input.jobId));
    if (retry.status === "invalid") return retry;
    const requeued = await this.scanRepository.requeueJob(input.bookId, input.jobId, retry.value);
    if (!requeued) return ScanJob.retryRejection();
    return { status: "valid", value: undefined };
  }
}

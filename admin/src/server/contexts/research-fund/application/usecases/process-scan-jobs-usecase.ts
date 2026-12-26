import "server-only";
import { ScanJob } from "@/server/contexts/research-fund/domain/models/scan-job";
import type { ReceiptExtractionGateway } from "@/server/contexts/research-fund/domain/repositories/receipt-extraction-gateway.interface";
import type { DocumentStorage } from "@/server/contexts/research-fund/domain/repositories/document-storage.interface";
import type {
  ClaimedScanJob,
  ScanRepository,
} from "@/server/contexts/research-fund/domain/repositories/scan-repository.interface";
import {
  matchPayeeByIssuer,
  payeeToRegisterForIssuer,
} from "@/server/contexts/research-fund/domain/services/issuer-payee-matcher";
import { payeeAliasFromIssuer } from "@/server/contexts/research-fund/domain/models/payee-alias";
import { buildScanDraftEntries } from "@/server/contexts/research-fund/domain/services/scan-journal-builder";
import { ResearchFundDocument } from "@/server/contexts/research-fund/domain/models/document";
import { DocumentFormat } from "@/server/contexts/research-fund/domain/models/document-format";

interface ProcessScanJobsResult {
  processed: number;
  succeeded: number;
  failed: number;
  hasMore: boolean;
}

export class ProcessScanJobsUsecase {
  constructor(
    private scanRepository: ScanRepository,
    private storage: DocumentStorage,
    private gateway: ReceiptExtractionGateway,
  ) {}

  async execute(input: { bookId: string; userId: string }): Promise<ProcessScanJobsResult> {
    const validation = ResearchFundDocument.validateId(input.bookId);
    if (validation.status === "invalid") throw new Error(validation.errors[0].message);

    await this.scanRepository.releaseStaleJobs(input.bookId, ScanJob.staleBefore(new Date()));

    const before = await this.scanRepository.countUnfinished(input.bookId);
    const limit = ScanJob.claimableCount(before.running);
    if (limit === 0) {
      return {
        processed: 0,
        succeeded: 0,
        failed: 0,
        hasMore: before.queued + before.running > 0,
      };
    }

    const jobs = await this.scanRepository.claimJobs(input.bookId, limit);
    let succeeded = 0;
    let failed = 0;
    for (const job of jobs) {
      const ok = await this.runJob(job, input);
      if (ok) succeeded += 1;
      else failed += 1;
    }

    const after = await this.scanRepository.countUnfinished(input.bookId);
    return {
      processed: jobs.length,
      succeeded,
      failed,
      hasMore: after.queued + after.running > 0,
    };
  }

  private async runJob(
    job: ClaimedScanJob,
    input: { bookId: string; userId: string },
  ): Promise<boolean> {
    let rawJson: unknown;
    try {
      const mime = DocumentFormat.validate(job.mime, "extraction");
      if (mime.status === "invalid") {
        await this.scanRepository.failJob(job.id, mime.errors[0].message);
        return false;
      }
      const bytes = await this.storage.download(job.storageKey);
      if (bytes.status === "invalid") {
        await this.scanRepository.failJob(job.id, bytes.errors[0].message);
        return false;
      }
      const extracted = await this.gateway.extract({
        document: { bytes: bytes.value, mime: mime.value },
        officePrompt: job.officePrompt,
        rereadInstruction: job.rereadInstruction,
      });
      if (extracted.status === "invalid") {
        await this.scanRepository.failJob(job.id, extracted.errors[0].message);
        return false;
      }
      rawJson = extracted.value;
      const accounts = await this.scanRepository.accounts();
      const entries = buildScanDraftEntries(extracted.value, {
        documentId: job.documentId,
        accounts,
      });
      if (entries.status === "invalid") {
        await this.scanRepository.failJob(job.id, entries.errors[0].message, rawJson);
        return false;
      }
      const payees = await this.scanRepository.payees(input.bookId);
      const payee = matchPayeeByIssuer(extracted.value.issuer, payees);
      await this.scanRepository.completeJob({
        bookId: input.bookId,
        jobId: job.id,
        documentId: job.documentId,
        rawJson: extracted.value,
        entries: entries.value,
        userId: input.userId,
        replaceDrafts: ScanJob.isReread(job),
        payeeId: payee?.id ?? null,
        newPayee: payee === null ? payeeToRegisterForIssuer(extracted.value.issuer, payees) : null,
        payeeAlias: payeeAliasFromIssuer(extracted.value.issuer),
      });
      return true;
    } catch (error) {
      await this.scanRepository.failJob(
        job.id,
        error instanceof Error && error.message
          ? error.message
          : "読み取りに失敗しました。再実行してください",
        rawJson,
      );
      return false;
    }
  }
}

import "server-only";
import { DocumentMaskingPolicy } from "@/server/contexts/research-fund/domain/models/document-masking";
import { DocumentFormat } from "@/server/contexts/research-fund/domain/models/document-format";
import { MaskingRevisionPolicy } from "@/server/contexts/research-fund/domain/models/masking-revision";
import type {
  ClaimedMaskingDocument,
  ClaimedMaskingRevision,
  DocumentMaskingRepository,
} from "@/server/contexts/research-fund/domain/repositories/document-masking-repository.interface";
import type { DocumentMaskingQueue } from "@/server/contexts/research-fund/domain/repositories/document-masking-queue.interface";
import type { DocumentStorage } from "@/server/contexts/research-fund/domain/repositories/document-storage.interface";
import type { ReceiptMaskingRevisionService } from "@/server/contexts/research-fund/application/services/receipt-masking-revision-service";
import type { ReceiptMaskingService } from "@/server/contexts/research-fund/application/services/receipt-masking-service";

interface ProcessDocumentMaskingResult {
  processed: number;
  succeeded: number;
  failed: number;
  remaining: number;
}

export class ProcessDocumentMaskingUsecase {
  constructor(
    private repository: DocumentMaskingRepository,
    private storage: DocumentStorage,
    private masking: Pick<ReceiptMaskingService, "mask">,
    private queue: DocumentMaskingQueue,
    private reviser: Pick<ReceiptMaskingRevisionService, "revise">,
  ) {}

  async execute(): Promise<ProcessDocumentMaskingResult> {
    const before = await this.repository.countUnfinished();
    if (DocumentMaskingPolicy.claimableCount(before.running) === 0)
      return { processed: 0, succeeded: 0, failed: 0, remaining: before.pending + before.running };

    const document = await this.repository.claimNext();
    if (!document)
      return { processed: 0, succeeded: 0, failed: 0, remaining: before.pending + before.running };

    const succeeded =
      document.revision === null
        ? await this.maskDocument(document)
        : await this.reviseDocument(document, document.revision);
    const after = await this.repository.countUnfinished();
    if (after.pending > 0) await this.queue.notify();
    return {
      processed: 1,
      succeeded: succeeded ? 1 : 0,
      failed: succeeded ? 0 : 1,
      remaining: after.pending + after.running,
    };
  }

  private async maskDocument(document: ClaimedMaskingDocument): Promise<boolean> {
    try {
      const mime = DocumentFormat.validate(document.mime, "masking");
      if (mime.status === "invalid") {
        await this.fail(document, mime.errors[0].message);
        return false;
      }
      const original = await this.storage.download(document.storageKey);
      if (original.status === "invalid") {
        await this.fail(document, original.errors[0].message);
        return false;
      }
      const masked = await this.masking.mask({
        bytes: original.value,
        mime: mime.value,
        instruction: document.instruction,
      });
      const uploaded = await this.storage.upload(masked.bytes, masked.mime);
      if (uploaded.status === "invalid") {
        await this.fail(document, uploaded.errors[0].message);
        return false;
      }
      const recorded = await this.repository.complete({
        claimed: document,
        maskedKey: uploaded.value,
        regions: masked.regions,
      });
      if (!recorded.recorded) {
        await this.removeQuietly(uploaded.value);
        return false;
      }
      if (recorded.replacedKey !== null) await this.removeQuietly(recorded.replacedKey);
      return true;
    } catch (error) {
      await this.fail(document, failureMessage(error));
      return false;
    }
  }

  private async reviseDocument(
    document: ClaimedMaskingDocument,
    revision: ClaimedMaskingRevision,
  ): Promise<boolean> {
    const { instruction, regions } = revision;
    const settleFailed = async (reason: string) => {
      await this.repository.settleRevision(
        document,
        MaskingRevisionPolicy.failed(instruction, reason),
      );
      return false;
    };
    try {
      if (regions === null) {
        await this.repository.settleRevision(
          document,
          MaskingRevisionPolicy.regionsMissing(instruction),
        );
        return false;
      }
      const mime = DocumentFormat.validate(document.mime, "masking");
      if (mime.status === "invalid") return await settleFailed(mime.errors[0].message);
      const original = await this.storage.download(document.storageKey);
      if (original.status === "invalid") return await settleFailed(original.errors[0].message);
      const revised = await this.reviser.revise({
        bytes: original.value,
        mime: mime.value,
        regions,
        instruction,
      });
      if (revised.kind === "unresolved") {
        await this.repository.settleRevision(
          document,
          MaskingRevisionPolicy.unresolved(instruction),
        );
        return true;
      }
      const uploaded = await this.storage.upload(revised.bytes, revised.mime);
      if (uploaded.status === "invalid") return await settleFailed(uploaded.errors[0].message);
      const recorded = await this.repository.complete({
        claimed: document,
        maskedKey: uploaded.value,
        regions: revised.regions,
        revision: MaskingRevisionPolicy.applied(instruction, revised.changes),
      });
      if (!recorded.recorded) {
        await this.removeQuietly(uploaded.value);
        return false;
      }
      if (recorded.replacedKey !== null) await this.removeQuietly(recorded.replacedKey);
      return true;
    } catch (error) {
      return await settleFailed(failureMessage(error));
    }
  }

  private async fail(document: ClaimedMaskingDocument, message: string): Promise<void> {
    await this.repository.fail(document, DocumentMaskingPolicy.errorMessage(message));
  }

  private async removeQuietly(storageKey: string): Promise<void> {
    try {
      await this.storage.remove(storageKey);
    } catch {}
  }
}

function failureMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "公開領収書の作成に失敗しました。作り直してください";
}

import type { ScanJobStatus } from "@/server/contexts/research-fund/domain/models/scan-batch";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

// why: 1 件ごとに LLM を呼ぶので、サーバーレス関数の実行時間の上限に収まる件数にする
export const SCAN_JOB_BATCH_SIZE = 2;

// why: サーバーレス関数が途中で落ちると、ジョブが running のまま残る
export const SCAN_JOB_STALE_MS = 5 * 60 * 1000;

const SCAN_JOB_TRANSITIONS: Readonly<Record<ScanJobStatus, readonly ScanJobStatus[]>> = {
  queued: ["running"],
  running: ["succeeded", "failed", "queued"],
  succeeded: [],
  failed: ["queued"],
};

export const ScanJob = {
  claimableCount(runningCount: number): number {
    return Math.max(0, SCAN_JOB_BATCH_SIZE - runningCount);
  },

  staleBefore(now: Date): Date {
    return new Date(now.getTime() - SCAN_JOB_STALE_MS);
  },

  canTransition(from: ScanJobStatus, to: ScanJobStatus): boolean {
    return SCAN_JOB_TRANSITIONS[from].includes(to);
  },

  retry(status: ScanJobStatus | null): ResearchFundResult<ScanJobStatus> {
    if (status !== "failed" || !ScanJob.canTransition(status, "queued"))
      return ScanJob.retryRejection();
    return { status: "valid", value: status };
  },

  retryRejection(): ResearchFundResult<never> {
    return invalidResearchFundResult(
      "jobId",
      RF_ERROR_CODES.INVALID_STATUS_TRANSITION,
      "このジョブは再実行できません。画面を再読み込みしてください",
    );
  },

  isReread(job: { rereadInstruction: string | null }): boolean {
    return job.rereadInstruction !== null;
  },
};

export class ScanJobError extends Error {}

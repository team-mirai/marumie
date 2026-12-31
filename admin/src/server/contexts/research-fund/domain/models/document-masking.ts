import type { DocumentMaskingRegion } from "@/server/contexts/research-fund/domain/models/masking-region";
import type { MaskingRevision } from "@/server/contexts/research-fund/domain/models/masking-revision";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

export type DocumentMaskingStatus = "pending" | "running" | "succeeded" | "failed";

export interface DocumentMaskingConfirmation {
  confirmedAt: string;
  confirmedBy: string | null;
}

export interface DocumentMasking {
  documentId: string;
  status: DocumentMaskingStatus;
  error: string | null;
  regionCount: number | null;
  regions: DocumentMaskingRegion[] | null;
  hasMaskedVersion: boolean;
  instruction: string | null;
  imageVersion: string;
  confirmation: DocumentMaskingConfirmation | null;
  revision: MaskingRevision | null;
}

export const MASKING_INSTRUCTION_MAX_LENGTH = 1000;

export const MASKING_MAX_RUNNING = 3;

// why: Vercel の関数は実行時間の上限（maxDuration の 300 秒）まで動きうるので、まだ動いている作成を失効とみなさない長さにする
export const MASKING_STALE_MS = 6 * 60 * 1000;

// why: LLM をページごとに順に呼ぶので、Vercel の関数の実行時間の上限（maxDuration の 300 秒）に収まるページ数にする
export const MAX_MASKING_PAGES = 20;

const MAX_ERROR_LENGTH = 500;

const REQUESTABLE_STATUSES: readonly DocumentMaskingStatus[] = ["pending", "succeeded", "failed"];

const BULK_REGENERATION_STATUSES: readonly DocumentMaskingStatus[] = ["succeeded", "failed"];

const PUBLISHABLE_STATUS: DocumentMaskingStatus = "succeeded";

const STALLED_RETRY_NOTE = "前回の作成が途中で止まったため、作り直しています";
const STALLED_FAILURE = "作成が途中で止まりました。ページ数を減らすなどしてから作り直してください";

export type DocumentMaskingStatusCounts = Record<DocumentMaskingStatus, number>;

export interface DocumentMaskingRegenerationProgress {
  targetCount: number;
  remainingCount: number;
  failedCount: number;
  confirmedCount: number;
}

export interface StalledMaskingDestination {
  status: Extract<DocumentMaskingStatus, "pending" | "failed">;
  error: string;
}

export const DocumentMaskingPolicy = {
  claimableCount(runningCount: number): number {
    return Math.max(0, MASKING_MAX_RUNNING - runningCount);
  },

  staleBefore(now: Date): Date {
    return new Date(now.getTime() - MASKING_STALE_MS);
  },

  requestableStatuses: REQUESTABLE_STATUSES,

  canRequest(status: DocumentMaskingStatus): boolean {
    return REQUESTABLE_STATUSES.includes(status);
  },

  validateRequest(status: DocumentMaskingStatus): ResearchFundResult<undefined> {
    if (DocumentMaskingPolicy.canRequest(status)) return { status: "valid", value: undefined };
    return DocumentMaskingPolicy.inProgress();
  },

  inProgress(): ResearchFundResult<never> {
    return invalidResearchFundResult(
      "documentId",
      RF_ERROR_CODES.INVALID_DOCUMENT,
      "公開領収書を作成中です。終わってから作り直してください",
    );
  },

  stalledDestination(error: string | null): StalledMaskingDestination {
    if (error === null) return { status: "pending", error: STALLED_RETRY_NOTE };
    return { status: "failed", error: STALLED_FAILURE };
  },

  visibleError(status: DocumentMaskingStatus, error: string | null): string | null {
    return status === "failed" ? error : null;
  },

  bulkRegenerationStatuses: BULK_REGENERATION_STATUSES,

  regenerationProgress(
    counts: DocumentMaskingStatusCounts,
    confirmedCount: number,
  ): DocumentMaskingRegenerationProgress {
    return {
      targetCount: BULK_REGENERATION_STATUSES.reduce((sum, status) => sum + counts[status], 0),
      remainingCount: counts.pending + counts.running,
      failedCount: counts.failed,
      confirmedCount,
    };
  },

  canRecreate(status: DocumentMaskingStatus): boolean {
    return status === "failed";
  },

  publishableStatus: PUBLISHABLE_STATUS,

  isPublishable(status: DocumentMaskingStatus, hasMaskedVersion: boolean): boolean {
    return status === PUBLISHABLE_STATUS && hasMaskedVersion;
  },

  validateInstruction(value: string | null | undefined): ResearchFundResult<string | null> {
    const instruction = value?.trim() ?? "";
    if (instruction.length === 0) return { status: "valid", value: null };
    if (instruction.length > MASKING_INSTRUCTION_MAX_LENGTH)
      return invalidResearchFundResult(
        "instruction",
        RF_ERROR_CODES.INVALID_MASKING_INSTRUCTION,
        `追加の指示は${MASKING_INSTRUCTION_MAX_LENGTH}文字以内で入力してください`,
      );
    return { status: "valid", value: instruction };
  },

  errorMessage(message: string): string {
    return (message.trim() || "公開領収書の作成に失敗しました").slice(0, MAX_ERROR_LENGTH);
  },

  pageLimitRejection(pageCount: number): string | null {
    if (pageCount <= MAX_MASKING_PAGES) return null;
    return `${pageCount}ページあり、マスクできるページ数の上限（${MAX_MASKING_PAGES}ページ）を超えています`;
  },
};

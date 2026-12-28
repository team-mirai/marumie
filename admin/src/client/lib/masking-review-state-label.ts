import type { MaskingReviewState } from "@/server/contexts/research-fund/domain/models/masking-review";

export const MASKING_REVIEW_STATE_LABELS: Record<MaskingReviewState, string> = {
  confirmed: "確認済み",
  unconfirmed: "未確認",
  revising: "修正中",
  pending: "未作成",
  running: "作成中",
  failed: "失敗",
};

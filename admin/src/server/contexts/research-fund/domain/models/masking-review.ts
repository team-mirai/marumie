import {
  type DocumentMasking,
  DocumentMaskingPolicy,
  type DocumentMaskingStatus,
} from "@/server/contexts/research-fund/domain/models/document-masking";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

export type MaskingReviewState =
  "confirmed" | "unconfirmed" | "revising" | Exclude<DocumentMaskingStatus, "succeeded">;

const REVISING_STATUSES: readonly DocumentMaskingStatus[] = ["pending", "running"];

export const MaskingReview = {
  stateOf(masking: DocumentMasking | undefined): MaskingReviewState {
    if (masking === undefined) return "pending";
    if (MaskingReview.isRevising(masking)) return "revising";
    if (DocumentMaskingPolicy.isPublishable(masking.status, masking.hasMaskedVersion))
      return masking.confirmation === null ? "unconfirmed" : "confirmed";
    return masking.status === "succeeded" ? "pending" : masking.status;
  },

  isRevising(masking: Pick<DocumentMasking, "status" | "hasMaskedVersion" | "revision">): boolean {
    return (
      masking.hasMaskedVersion &&
      REVISING_STATUSES.includes(masking.status) &&
      masking.revision?.outcome.kind === "requested"
    );
  },

  isReviewable(state: MaskingReviewState): state is "confirmed" | "unconfirmed" {
    return state === "confirmed" || state === "unconfirmed";
  },

  imagesReplaced(): ResearchFundResult<never> {
    return invalidResearchFundResult(
      "imageVersion",
      RF_ERROR_CODES.DOCUMENT_IMAGE_REPLACED,
      "見ている間に、書類が別の画像に置き換わりました。読み直してから、もう一度見比べてください",
    );
  },

  validateConfirm(
    current: { status: DocumentMaskingStatus; hasMaskedVersion: boolean; imageVersion: string },
    viewedVersion: string,
  ): ResearchFundResult<undefined> {
    if (current.imageVersion !== viewedVersion) return MaskingReview.imagesReplaced();
    if (!DocumentMaskingPolicy.isPublishable(current.status, current.hasMaskedVersion))
      return invalidResearchFundResult(
        "documentId",
        RF_ERROR_CODES.INVALID_DOCUMENT,
        "公開領収書ができていないため、確認済みにできません",
      );
    return { status: "valid", value: undefined };
  },
};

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

const UNFINISHED_STATUSES: readonly DocumentMaskingStatus[] = ["pending", "running"];

export const MaskingReview = {
  stateOf(masking: DocumentMasking | undefined): MaskingReviewState {
    if (masking === undefined) return "pending";
    if (MaskingReview.isRevising(masking)) return "revising";
    return MaskingReview.stateFrom({ ...masking, confirmed: masking.confirmation !== null });
  },

  stateFrom(masking: {
    status: DocumentMaskingStatus;
    hasMaskedVersion: boolean;
    confirmed: boolean;
  }): MaskingReviewState {
    if (DocumentMaskingPolicy.isPublishable(masking.status, masking.hasMaskedVersion))
      return masking.confirmed ? "confirmed" : "unconfirmed";
    return masking.status === "succeeded" ? "pending" : masking.status;
  },

  isRegenerating(masking: Pick<DocumentMasking, "status" | "hasMaskedVersion">): boolean {
    return masking.hasMaskedVersion && UNFINISHED_STATUSES.includes(masking.status);
  },

  isRevising(masking: Pick<DocumentMasking, "status" | "hasMaskedVersion" | "revision">): boolean {
    return MaskingReview.isRegenerating(masking) && masking.revision?.outcome.kind === "requested";
  },

  isReviewable(state: MaskingReviewState): state is "confirmed" | "unconfirmed" {
    return state === "confirmed" || state === "unconfirmed";
  },

  publicPageNotice(state: MaskingReviewState, published: boolean): string | null {
    if (!published) return null;
    return state === "confirmed"
      ? "公開中です。変更すると、再確認が終わるまで「準備中」と表示されます"
      : "公開ページでは「準備中」と表示しています";
  },

  appearsOnPublicPage(state: MaskingReviewState): boolean {
    return state === "confirmed";
  },

  publicPageAppearance(state: MaskingReviewState, published: boolean): string {
    if (MaskingReview.appearsOnPublicPage(state))
      return published ? "公開ページに表示中" : "公開すると表示";
    return published ? "公開ページでは「準備中」と表示中" : "公開しても「準備中」と表示";
  },

  imagesReplaced(): ResearchFundResult<never> {
    return invalidResearchFundResult(
      "imageVersion",
      RF_ERROR_CODES.DOCUMENT_IMAGE_REPLACED,
      "見ている間に、書類が別の画像に置き換わりました。読み直してから、もう一度見比べてください",
    );
  },

  recreationConflict(status: DocumentMaskingStatus): ResearchFundResult<never> {
    return UNFINISHED_STATUSES.includes(status)
      ? DocumentMaskingPolicy.inProgress()
      : MaskingReview.imagesReplaced();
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

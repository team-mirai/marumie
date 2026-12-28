import {
  type DocumentMasking,
  DocumentMaskingPolicy,
  type DocumentMaskingStatus,
  MASKING_INSTRUCTION_MAX_LENGTH,
} from "@/server/contexts/research-fund/domain/models/document-masking";
import {
  type DocumentMaskingRegion,
  DocumentMaskingRegionPolicy,
} from "@/server/contexts/research-fund/domain/models/masking-region";
import { MaskingReview } from "@/server/contexts/research-fund/domain/models/masking-review";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

export type MaskingRevisionAction = "mask" | "unmask";

export interface MaskingRevisionChange {
  action: MaskingRevisionAction;
  item: string;
  region: DocumentMaskingRegion;
}

export type MaskingRevisionOutcome =
  | { kind: "requested" }
  | { kind: "applied"; changes: MaskingRevisionChange[] }
  | { kind: "unresolved" }
  | { kind: "failed"; reason: string };

export interface MaskingRevision {
  instruction: string;
  outcome: MaskingRevisionOutcome;
}

export const MASKING_REQUEST_PAGE_STATUSES = [
  "resolved",
  "already_satisfied",
  "not_on_page",
  "unresolved",
] as const;

export type MaskingRequestPageStatus = (typeof MASKING_REQUEST_PAGE_STATUSES)[number];

export interface MaskingRequestAnswer {
  requestIndex: number;
  status: MaskingRequestPageStatus;
}

export interface MaskingRevisionEdits {
  unmask: { regionIndex: number; item: string }[];
  mask: { region: DocumentMaskingRegion; item: string }[];
  requests: MaskingRequestPageStatus[][];
}

type AppliedMaskingRevision =
  | { kind: "applied"; regions: DocumentMaskingRegion[]; changes: MaskingRevisionChange[] }
  | { kind: "unresolved" };

const MASKING_REVISION_ITEM_MAX_LENGTH = 40;

const ACTION_LABELS: Record<MaskingRevisionAction, string> = {
  mask: "マスク",
  unmask: "マスクを解除",
};

const UNRESOLVED_MESSAGE = "修正箇所を特定できませんでした。項目名や位置を指定してください";
const STALLED_REASON = "修正が途中で止まりました。もう一度修正してください";
const REGIONS_MISSING_REASON =
  "マスク箇所の位置が保存されていないため、修正できませんでした。公開領収書を作り直してください";

export const MaskingRevisionPolicy = {
  unresolvedMessage: UNRESOLVED_MESSAGE,

  validateInstruction(value: string | null | undefined): ResearchFundResult<string> {
    const instruction = value?.trim() ?? "";
    if (instruction.length === 0)
      return invalidResearchFundResult(
        "instruction",
        RF_ERROR_CODES.INVALID_MASKING_INSTRUCTION,
        "修正内容を入力してください",
      );
    if (instruction.length > MASKING_INSTRUCTION_MAX_LENGTH)
      return invalidResearchFundResult(
        "instruction",
        RF_ERROR_CODES.INVALID_MASKING_INSTRUCTION,
        `修正内容は${MASKING_INSTRUCTION_MAX_LENGTH}文字以内で入力してください`,
      );
    return { status: "valid", value: instruction };
  },

  validateRequest(
    current: {
      status: DocumentMaskingStatus;
      hasMaskedVersion: boolean;
      hasRegions: boolean;
      imageVersion: string;
    },
    viewedVersion: string,
  ): ResearchFundResult<undefined> {
    if (current.imageVersion !== viewedVersion) return MaskingReview.imagesReplaced();
    if (!DocumentMaskingPolicy.isPublishable(current.status, current.hasMaskedVersion))
      return invalidResearchFundResult(
        "documentId",
        RF_ERROR_CODES.INVALID_DOCUMENT,
        "公開領収書ができていないため、マスク箇所を修正できません",
      );
    if (!current.hasRegions)
      return invalidResearchFundResult(
        "documentId",
        RF_ERROR_CODES.MASKING_REGIONS_MISSING,
        MaskingRevisionPolicy.regionsMissingMessage,
      );
    return { status: "valid", value: undefined };
  },

  regionsMissingMessage:
    "この公開領収書はマスク箇所の位置が保存されていないため、修正する前に作り直す必要があります",

  canRevise(masking: DocumentMasking | undefined): boolean {
    return masking !== undefined && MaskingReview.isReviewable(MaskingReview.stateOf(masking));
  },

  needsRecreation(masking: DocumentMasking): boolean {
    return masking.regions === null;
  },

  requested(instruction: string): MaskingRevision {
    return { instruction, outcome: { kind: "requested" } };
  },

  pageStatuses(
    requestCount: number,
    answers: readonly MaskingRequestAnswer[],
    editedRequestIndexes: readonly number[],
  ): MaskingRequestPageStatus[] {
    const known = (index: number) => Number.isInteger(index) && index >= 0 && index < requestCount;
    const consistent =
      answers.every(({ requestIndex }) => known(requestIndex)) && editedRequestIndexes.every(known);
    return Array.from({ length: requestCount }, (_, index) => {
      const own = answers.filter(({ requestIndex }) => requestIndex === index);
      if (!consistent || own.length !== 1) return "unresolved";
      const [{ status }] = own;
      return (status === "resolved") === editedRequestIndexes.includes(index)
        ? status
        : "unresolved";
    });
  },

  apply(
    current: readonly DocumentMaskingRegion[],
    edits: MaskingRevisionEdits,
  ): AppliedMaskingRevision {
    if (!allRequestsSatisfied(edits.requests)) return { kind: "unresolved" };
    const removed = new Map<number, string>();
    for (const { regionIndex, item } of edits.unmask) {
      if (!Number.isInteger(regionIndex) || current[regionIndex] === undefined)
        return { kind: "unresolved" };
      if (!removed.has(regionIndex)) removed.set(regionIndex, item);
    }
    const added: { region: DocumentMaskingRegion; item: string }[] = [];
    for (const edit of edits.mask) {
      const restored = [...removed.keys()].find(
        (index) =>
          DocumentMaskingRegionPolicy.same(current[index], edit.region) &&
          current[index].label === edit.region.label,
      );
      if (restored !== undefined) {
        removed.delete(restored);
        continue;
      }
      const known = [
        ...current.filter((_, index) => !removed.has(index)),
        ...added.map((entry) => entry.region),
      ];
      if (known.some((region) => DocumentMaskingRegionPolicy.same(region, edit.region))) continue;
      added.push(edit);
    }
    const kept = current.filter((_, index) => !removed.has(index));
    const changes: MaskingRevisionChange[] = [
      ...[...removed].map(([index, item]) => ({
        action: "unmask" as const,
        item: itemName(item, current[index]),
        region: current[index],
      })),
      ...added.map(({ region, item }) => ({
        action: "mask" as const,
        item: itemName(item, region),
        region,
      })),
    ];
    if (changes.length === 0) return { kind: "unresolved" };
    return {
      kind: "applied",
      regions: [...kept, ...added.map((entry) => entry.region)],
      changes,
    };
  },

  applied(instruction: string, changes: MaskingRevisionChange[]): MaskingRevision {
    return { instruction, outcome: { kind: "applied", changes } };
  },

  unresolved(instruction: string): MaskingRevision {
    return { instruction, outcome: { kind: "unresolved" } };
  },

  failed(instruction: string, reason: string): MaskingRevision {
    return {
      instruction,
      outcome: { kind: "failed", reason: DocumentMaskingPolicy.errorMessage(reason) },
    };
  },

  regionsMissing(instruction: string): MaskingRevision {
    return MaskingRevisionPolicy.failed(instruction, REGIONS_MISSING_REASON);
  },

  stalled(instruction: string): MaskingRevision {
    return MaskingRevisionPolicy.failed(instruction, STALLED_REASON);
  },

  describeChange(change: Pick<MaskingRevisionChange, "action" | "item">): string {
    return `${ACTION_LABELS[change.action]}：${change.item}`;
  },
};

function allRequestsSatisfied(requests: readonly MaskingRequestPageStatus[][]): boolean {
  return (
    requests.length > 0 &&
    requests.every(
      (pages) =>
        !pages.includes("unresolved") &&
        pages.some((status) => status === "resolved" || status === "already_satisfied"),
    )
  );
}

function itemName(answer: string, region: DocumentMaskingRegion): string {
  const item = answer.trim().slice(0, MASKING_REVISION_ITEM_MAX_LENGTH);
  return item === "" ? region.label : item;
}

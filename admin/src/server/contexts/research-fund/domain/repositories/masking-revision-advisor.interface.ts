import type { LabeledMaskingRegion } from "@/server/contexts/research-fund/domain/models/masking-region";
import type { MaskingOccurrenceTarget } from "@/server/contexts/research-fund/domain/services/masking-target-locator";

export interface MaskedRegionOnPage extends LabeledMaskingRegion {
  id: number;
}

export const MASKING_REVISION_PAGE_STATUSES = [
  "resolved",
  "nothing_to_change",
  "unresolved",
] as const;

export interface MaskingRevisionAnswer {
  status: (typeof MASKING_REVISION_PAGE_STATUSES)[number];
  unmask: { id: number; item: string }[];
  mask: (MaskingOccurrenceTarget & { item: string })[];
}

export interface MaskingRevisionAdvisor {
  advise(page: {
    original: Uint8Array;
    masked: Uint8Array;
    width: number;
    height: number;
    pageNumber: number;
    pageCount: number;
    lines: string[];
    regions: MaskedRegionOnPage[];
    instruction: string;
  }): Promise<MaskingRevisionAnswer>;
}

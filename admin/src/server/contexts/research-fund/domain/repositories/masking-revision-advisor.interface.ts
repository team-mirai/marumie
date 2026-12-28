import type { LabeledMaskingRegion } from "@/server/contexts/research-fund/domain/models/masking-region";
import type { MaskingTarget } from "@/server/contexts/research-fund/domain/services/masking-target-locator";

export interface MaskedRegionOnPage extends LabeledMaskingRegion {
  id: number;
}

export interface MaskingRevisionAnswer {
  unmask: { id: number; item: string }[];
  mask: (MaskingTarget & { item: string })[];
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

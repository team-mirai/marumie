import type { LabeledMaskingRegion } from "@/server/contexts/research-fund/domain/models/masking-region";
import type { MaskingRequestAnswer } from "@/server/contexts/research-fund/domain/models/masking-revision";
import type { MaskingOccurrenceTarget } from "@/server/contexts/research-fund/domain/services/masking-target-locator";

export interface MaskedRegionOnPage extends LabeledMaskingRegion {
  id: number;
}

export interface MaskingRevisionAnswer {
  requests: MaskingRequestAnswer[];
  unmask: { requestIndex: number; id: number; item: string }[];
  mask: (MaskingOccurrenceTarget & { requestIndex: number; item: string })[];
}

export interface MaskingRevisionAdvisor {
  splitRequests(instruction: string): Promise<string[]>;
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
    requests: string[];
  }): Promise<MaskingRevisionAnswer>;
}

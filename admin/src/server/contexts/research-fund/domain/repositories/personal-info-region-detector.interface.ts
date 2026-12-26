import type { LabeledMaskingRegion } from "@/server/contexts/research-fund/domain/models/masking-region";

export interface PersonalInfoRegionDetector {
  detect(page: {
    jpeg: Uint8Array;
    width: number;
    height: number;
    instruction: string | null;
  }): Promise<LabeledMaskingRegion[]>;
}

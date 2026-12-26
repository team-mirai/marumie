import type { MaskingTarget } from "@/server/contexts/research-fund/domain/services/masking-target-locator";

export interface PersonalInfoTextSelector {
  select(page: {
    jpeg: Uint8Array;
    lines: string[];
    instruction: string | null;
  }): Promise<MaskingTarget[]>;
}

import "server-only";
import { anthropic } from "@ai-sdk/anthropic";
import { generateText, Output } from "ai";
import { z } from "zod";
import { MaskingLabelPolicy } from "@/server/contexts/research-fund/domain/models/masking-label";
import type { LabeledMaskingRegion } from "@/server/contexts/research-fund/domain/models/masking-region";
import type { PersonalInfoRegionDetector } from "@/server/contexts/research-fund/domain/repositories/personal-info-region-detector.interface";
import { buildPersonalInfoMaskingPrompt } from "@/server/contexts/research-fund/domain/services/personal-info-masking-prompt";

export function maskingModel(): string {
  return process.env.RESEARCH_FUND_MASKING_MODEL?.trim() || "claude-opus-5-5";
}

const regionsSchema = z.object({
  regions: z.array(
    z.object({
      label: z.string(),
      x: z.number(),
      y: z.number(),
      width: z.number(),
      height: z.number(),
    }),
  ),
});

export class VercelAIPersonalInfoRegionDetector implements PersonalInfoRegionDetector {
  async detect(page: {
    jpeg: Uint8Array;
    width: number;
    height: number;
    instruction: string | null;
  }): Promise<LabeledMaskingRegion[]> {
    const { output } = await generateText({
      model: anthropic(maskingModel()),
      system: buildPersonalInfoMaskingPrompt(page.width, page.height, page.instruction),
      messages: [
        {
          role: "user",
          content: [{ type: "image", image: page.jpeg, mediaType: "image/jpeg" }],
        },
      ],
      output: Output.object({ schema: regionsSchema }),
      abortSignal: AbortSignal.timeout(120_000),
    });
    return output.regions.map(({ label, x, y, width, height }) => ({
      x,
      y,
      width,
      height,
      label: MaskingLabelPolicy.fromAnswer(label),
    }));
  }
}

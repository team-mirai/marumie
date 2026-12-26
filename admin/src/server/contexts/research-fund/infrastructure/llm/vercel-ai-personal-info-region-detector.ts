import "server-only";
import { anthropic } from "@ai-sdk/anthropic";
import { generateText, Output } from "ai";
import { z } from "zod";
import { MaskingLabelPolicy } from "@/server/contexts/research-fund/domain/models/masking-label";
import type { LabeledMaskingRegion } from "@/server/contexts/research-fund/domain/models/masking-region";
import type { PersonalInfoRegionDetector } from "@/server/contexts/research-fund/domain/repositories/personal-info-region-detector.interface";
import { buildPersonalInfoMaskingPrompt } from "@/server/contexts/research-fund/domain/services/personal-info-masking-prompt";

/** 黒塗り箇所の判定に使うモデル（文字列を選ぶときも座標で答えさせるときも同じ） */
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

/**
 * 塗る箇所の判定も座標の特定も LLM だけで行う。読み取った文字に塗る対象が見つからなかったページで、
 * 漏らさない側に倒すためだけに使う（通常は VercelAIPersonalInfoTextSelector が文字列を選び、位置は読み取った文字で決める。#2234）
 */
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

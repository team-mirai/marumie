import "server-only";
import { anthropic } from "@ai-sdk/anthropic";
import { generateText, Output } from "ai";
import { z } from "zod";
import { MaskingLabelPolicy } from "@/server/contexts/research-fund/domain/models/masking-label";
import type { PersonalInfoTextSelector } from "@/server/contexts/research-fund/domain/repositories/personal-info-text-selector.interface";
import type { MaskingTarget } from "@/server/contexts/research-fund/domain/services/masking-target-locator";
import {
  buildPersonalInfoTextSelectionPrompt,
  formatReadLines,
} from "@/server/contexts/research-fund/domain/services/personal-info-masking-prompt";
import { maskingModel } from "@/server/contexts/research-fund/infrastructure/llm/vercel-ai-personal-info-region-detector";

const targetsSchema = z.object({
  targets: z.array(
    z.object({
      line: z.number().int().nullable(),
      text: z.string(),
      label: z.string(),
    }),
  ),
});

/** 塗る文字列を LLM に選ばせる（#2234）。位置は読み取った文字から決めるので、座標は答えさせない */
export class VercelAIPersonalInfoTextSelector implements PersonalInfoTextSelector {
  async select(page: {
    jpeg: Uint8Array;
    lines: string[];
    instruction: string | null;
  }): Promise<MaskingTarget[]> {
    const { output } = await generateText({
      model: anthropic(maskingModel()),
      system: buildPersonalInfoTextSelectionPrompt(page.instruction),
      messages: [
        {
          role: "user",
          content: [
            { type: "image", image: page.jpeg, mediaType: "image/jpeg" },
            { type: "text", text: formatReadLines(page.lines) },
          ],
        },
      ],
      output: Output.object({ schema: targetsSchema }),
      abortSignal: AbortSignal.timeout(120_000),
    });
    // プロンプトの行番号は 1 始まり。示していない番号は、読み取った行に無いものとして扱う
    return output.targets.map(({ line, text, label }) => ({
      lineIndex: line === null || line < 1 || line > page.lines.length ? null : line - 1,
      text,
      label: MaskingLabelPolicy.fromAnswer(label),
    }));
  }
}

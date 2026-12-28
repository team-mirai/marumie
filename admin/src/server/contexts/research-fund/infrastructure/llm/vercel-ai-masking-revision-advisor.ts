import "server-only";
import { anthropic } from "@ai-sdk/anthropic";
import { generateText, Output } from "ai";
import { z } from "zod";
import { MaskingLabelPolicy } from "@/server/contexts/research-fund/domain/models/masking-label";
import {
  MASKING_REVISION_PAGE_STATUSES,
  type MaskedRegionOnPage,
  type MaskingRevisionAdvisor,
  type MaskingRevisionAnswer,
} from "@/server/contexts/research-fund/domain/repositories/masking-revision-advisor.interface";
import {
  buildMaskingRevisionPrompt,
  formatRevisionInput,
} from "@/server/contexts/research-fund/domain/services/masking-revision-prompt";
import { maskingModel } from "@/server/contexts/research-fund/infrastructure/llm/vercel-ai-personal-info-region-detector";

const answerSchema = z.object({
  status: z.enum(MASKING_REVISION_PAGE_STATUSES),
  unmask: z.array(z.object({ id: z.number().int(), item: z.string() })),
  mask: z.array(
    z.object({
      line: z.number().int().nullable(),
      text: z.string(),
      occurrence: z.number().int().nullable(),
      label: z.string(),
      item: z.string(),
    }),
  ),
});

export class VercelAIMaskingRevisionAdvisor implements MaskingRevisionAdvisor {
  async advise(page: {
    original: Uint8Array;
    masked: Uint8Array;
    width: number;
    height: number;
    pageNumber: number;
    pageCount: number;
    lines: string[];
    regions: MaskedRegionOnPage[];
    instruction: string;
  }): Promise<MaskingRevisionAnswer> {
    const { output } = await generateText({
      model: anthropic(maskingModel()),
      system: buildMaskingRevisionPrompt(page.width, page.height),
      messages: [
        {
          role: "user",
          content: [
            { type: "image", image: page.original, mediaType: "image/jpeg" },
            { type: "image", image: page.masked, mediaType: "image/jpeg" },
            { type: "text", text: formatRevisionInput(page) },
          ],
        },
      ],
      output: Output.object({ schema: answerSchema }),
      abortSignal: AbortSignal.timeout(120_000),
    });
    return {
      status: output.status,
      unmask: output.unmask,
      mask: output.mask.map(({ line, text, occurrence, label, item }) => ({
        lineIndex: line === null ? null : line - 1,
        text,
        occurrence,
        label: MaskingLabelPolicy.fromAnswer(label),
        item,
      })),
    };
  }
}

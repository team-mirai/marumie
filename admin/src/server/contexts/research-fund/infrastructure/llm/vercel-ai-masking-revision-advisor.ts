import "server-only";
import { anthropic } from "@ai-sdk/anthropic";
import { generateText, Output } from "ai";
import { z } from "zod";
import { MaskingLabelPolicy } from "@/server/contexts/research-fund/domain/models/masking-label";
import { MASKING_REQUEST_PAGE_STATUSES } from "@/server/contexts/research-fund/domain/models/masking-revision";
import type {
  MaskedRegionOnPage,
  MaskingRevisionAdvisor,
  MaskingRevisionAnswer,
} from "@/server/contexts/research-fund/domain/repositories/masking-revision-advisor.interface";
import {
  buildMaskingRequestSplitPrompt,
  buildMaskingRevisionPrompt,
  formatInstruction,
  formatRevisionInput,
} from "@/server/contexts/research-fund/domain/services/masking-revision-prompt";
import { maskingModel } from "@/server/contexts/research-fund/infrastructure/llm/vercel-ai-personal-info-region-detector";

const splitSchema = z.object({ requests: z.array(z.string()) });

const answerSchema = z.object({
  requests: z.array(
    z.object({ request: z.number().int(), status: z.enum(MASKING_REQUEST_PAGE_STATUSES) }),
  ),
  unmask: z.array(z.object({ request: z.number().int(), id: z.number().int(), item: z.string() })),
  mask: z.array(
    z.object({
      request: z.number().int(),
      line: z.number().int().nullable(),
      text: z.string(),
      occurrence: z.number().int().nullable(),
      label: z.string(),
      item: z.string(),
    }),
  ),
});

export class VercelAIMaskingRevisionAdvisor implements MaskingRevisionAdvisor {
  async splitRequests(instruction: string): Promise<string[]> {
    const { output } = await generateText({
      model: anthropic(maskingModel()),
      system: buildMaskingRequestSplitPrompt(),
      prompt: formatInstruction(instruction),
      output: Output.object({ schema: splitSchema }),
      abortSignal: AbortSignal.timeout(60_000),
    });
    const requests = output.requests.map((request) => request.trim());
    const mayLackRequest = requests.includes("");
    return mayLackRequest ? [] : requests;
  }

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
    requests: string[];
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
      requests: output.requests.map(({ request, status }) => ({
        requestIndex: request - 1,
        status,
      })),
      unmask: output.unmask.map(({ request, id, item }) => ({
        requestIndex: request - 1,
        id,
        item,
      })),
      mask: output.mask.map(({ request, line, text, occurrence, label, item }) => ({
        requestIndex: request - 1,
        lineIndex: line === null ? null : line - 1,
        text,
        occurrence,
        label: MaskingLabelPolicy.fromAnswer(label),
        item,
      })),
    };
  }
}

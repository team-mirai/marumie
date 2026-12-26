import "server-only";
import { openrouter } from "@openrouter/ai-sdk-provider";
import { generateText, jsonSchema, LoadAPIKeyError, NoObjectGeneratedError, Output } from "ai";
import { z } from "zod";
import { DocumentFormat } from "@/server/contexts/research-fund/domain/models/document-format";
import {
  ExtractedReceipt,
  extractedReceiptSchema,
} from "@/server/contexts/research-fund/domain/models/extracted-receipt";
import type {
  ReceiptExtractionGateway,
  ReceiptExtractionParams,
} from "@/server/contexts/research-fund/domain/repositories/receipt-extraction-gateway.interface";
import { buildReceiptExtractionPrompt } from "@/server/contexts/research-fund/domain/services/receipt-extraction-prompt";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

export function researchFundExtractionModel(): string {
  return process.env.RESEARCH_FUND_EXTRACTION_MODEL?.trim() || "anthropic/claude-opus-5.5";
}

export class VercelAIReceiptExtractionGateway implements ReceiptExtractionGateway {
  async extract(params: ReceiptExtractionParams): Promise<ResearchFundResult<ExtractedReceipt>> {
    const { document, officePrompt, rereadInstruction } = params;
    if (!document.bytes.length || !DocumentFormat.isSupported(document.mime)) {
      return invalidResearchFundResult(
        "document",
        RF_ERROR_CODES.INVALID_DOCUMENT,
        "JPEG・PNG・PDFの書類を指定してください",
      );
    }
    try {
      const { output } = await generateText({
        // why: strict な JSON Schema で使えるキーワード（minLength など）はプロバイダごとに違い、非対応のものがあるとリクエストごと拒否するモデルがある。スキーマは指示として渡し、出力は validate で検証する
        model: openrouter(researchFundExtractionModel(), { structuredOutputs: { strict: false } }),
        system: buildReceiptExtractionPrompt(officePrompt, rereadInstruction ?? null),
        messages: [
          {
            role: "user",
            content:
              document.mime === "application/pdf"
                ? [{ type: "file", data: document.bytes, mediaType: document.mime }]
                : [{ type: "image", image: document.bytes, mediaType: document.mime }],
          },
        ],
        output: Output.object({
          schema: jsonSchema<ExtractedReceipt>(z.toJSONSchema(extractedReceiptSchema), {
            validate: (value) => {
              const result = ExtractedReceipt.normalize(value);
              return result.status === "valid"
                ? { success: true, value: result.value }
                : { success: false, error: new Error(RF_ERROR_CODES.INVALID_EXTRACTION_OUTPUT) };
            },
          }),
        }),
        abortSignal: AbortSignal.timeout(60_000),
        maxRetries: 0,
      });
      return ExtractedReceipt.normalize(output);
    } catch (error) {
      // why: プロバイダのエラーはレスポンス本文やキーを含みうるので、詳細はサーバーログだけに残し、呼び出し元には返さない
      console.error("Receipt extraction failed:", error);
      if (NoObjectGeneratedError.isInstance(error)) {
        return invalidResearchFundResult(
          "",
          RF_ERROR_CODES.INVALID_EXTRACTION_OUTPUT,
          "領収書の構造化出力を取得できませんでした",
        );
      }
      if (LoadAPIKeyError.isInstance(error)) {
        return invalidResearchFundResult(
          "",
          RF_ERROR_CODES.EXTRACTION_API_KEY_MISSING,
          "LLMのAPIキーが未設定です。OPENROUTER_API_KEYを設定してください",
        );
      }
      return invalidResearchFundResult(
        "",
        RF_ERROR_CODES.EXTRACTION_FAILED,
        "領収書の読み取りに失敗しました",
      );
    }
  }
}

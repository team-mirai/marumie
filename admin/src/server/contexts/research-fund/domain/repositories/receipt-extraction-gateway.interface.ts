import type { DocumentMime } from "@/server/contexts/research-fund/domain/models/document-format";
import type { ExtractedReceipt } from "@/server/contexts/research-fund/domain/models/extracted-receipt";
import type { ResearchFundResult } from "@/server/contexts/research-fund/domain/types/validation";

export interface ReceiptExtractionParams {
  document: { bytes: Uint8Array; mime: DocumentMime };
  officePrompt: string;
  rereadInstruction?: string | null;
}

export interface ReceiptExtractionGateway {
  extract(params: ReceiptExtractionParams): Promise<ResearchFundResult<ExtractedReceipt>>;
}

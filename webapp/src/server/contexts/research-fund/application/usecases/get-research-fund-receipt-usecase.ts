import "server-only";
import { RESEARCH_FUND_RECEIPTS_PUBLISHED } from "@/server/contexts/research-fund/domain/models/research-fund-receipt-publication";
import type { ReceiptStorage } from "@/server/contexts/research-fund/domain/repositories/receipt-storage.interface";
import type { ResearchFundRepository } from "@/server/contexts/research-fund/domain/repositories/research-fund-repository.interface";

const SIGNED_URL_EXPIRES_IN = 300;

export class GetResearchFundReceiptUsecase {
  constructor(
    private repository: ResearchFundRepository,
    private storage: ReceiptStorage,
    private receiptsPublished: boolean = RESEARCH_FUND_RECEIPTS_PUBLISHED,
  ) {}

  async execute(entryId: string): Promise<string | null> {
    if (!this.receiptsPublished) return null;
    if (!/^[1-9]\d*$/.test(entryId)) return null;
    const receipt = await this.repository.findPublishedReceipt(entryId);
    if (!receipt) return null;
    return await this.storage.createSignedUrl(receipt.maskedKey, SIGNED_URL_EXPIRES_IN);
  }
}

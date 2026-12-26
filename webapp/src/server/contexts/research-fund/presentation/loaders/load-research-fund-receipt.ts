import "server-only";

import { GetResearchFundReceiptUsecase } from "@/server/contexts/research-fund/application/usecases/get-research-fund-receipt-usecase";
import { PrismaResearchFundRepository } from "@/server/contexts/research-fund/infrastructure/repositories/prisma-research-fund.repository";
import { SupabaseReceiptStorage } from "@/server/contexts/research-fund/infrastructure/storage/supabase-receipt-storage";
import { prisma } from "@/server/contexts/shared/infrastructure/prisma";

// why: Supabase の署名URLは期限が切れると開けなくなるので、ほかの loader と違ってキャッシュしない
export async function loadResearchFundReceiptUrl(entryId: string): Promise<string | null> {
  const storage = SupabaseReceiptStorage.fromEnv();
  if (!storage) return null;
  const usecase = new GetResearchFundReceiptUsecase(
    new PrismaResearchFundRepository(prisma),
    storage,
  );
  return await usecase.execute(entryId);
}

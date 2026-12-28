"use server";
import "server-only";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/server/contexts/auth/presentation/loaders/require-role";
import {
  buildRefreshPublicReceiptsUsecase,
  buildRequestAllDocumentMaskingsUsecase,
} from "@/server/contexts/research-fund/presentation/loaders/load-document-masking";

export async function regenerateAllDocumentMaskings() {
  await requireRole("admin");
  try {
    const result = await buildRequestAllDocumentMaskingsUsecase().execute();
    const cacheWarning = await buildRefreshPublicReceiptsUsecase().execute({
      regeneratedCount: result.requested,
    });
    revalidatePath("/(auth)", "layout");
    return { success: true as const, requested: result.requested, cacheWarning };
  } catch {
    return {
      success: false as const,
      error: "公開領収書の一括の作り直しを受け付けられませんでした。時間をおいて再度お試しください",
    };
  }
}

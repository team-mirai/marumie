"use server";
import "server-only";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/server/contexts/auth/presentation/loaders/require-role";
import { buildRequestAllDocumentMaskingsUsecase } from "@/server/contexts/research-fund/presentation/loaders/load-document-masking";

/**
 * 全議員室・全帳簿の書類の公開用の版を、まとめて作り直す（#2254）。管理者だけが使える。
 * 作成済み・失敗の書類を作り直しの対象に戻し、作成はキューから呼ばれたサーバー側の処理が順に進める
 */
export async function regenerateAllDocumentMaskings() {
  await requireRole("admin");
  try {
    const result = await buildRequestAllDocumentMaskingsUsecase().execute();
    revalidatePath("/(auth)", "layout");
    return { success: true as const, requested: result.requested };
  } catch {
    return {
      success: false as const,
      error: "公開用の版の一括の作り直しを受け付けられませんでした。時間をおいて再度お試しください",
    };
  }
}

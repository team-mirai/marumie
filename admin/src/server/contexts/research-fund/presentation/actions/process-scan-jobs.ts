"use server";
import "server-only";
import { revalidatePath } from "next/cache";
import { requireResearchFundWriter } from "@/server/contexts/auth/presentation/loaders/require-research-fund-writer";
import { requireJournalTarget } from "@/server/contexts/research-fund/presentation/loaders/load-journal-review";
import { buildProcessScanJobsUsecase } from "@/server/contexts/research-fund/presentation/loaders/load-scan";

export async function processScanJobs(politicianId: string, bookId: string) {
  const user = await requireResearchFundWriter(politicianId);
  if (!(await requireJournalTarget(politicianId, bookId)))
    return { success: false as const, error: "現在の対象帳簿を選択し直してください" };
  try {
    const result = await buildProcessScanJobsUsecase().execute({ bookId, userId: user.id });
    revalidatePath("/(auth)", "layout");
    return { success: true as const, ...result };
  } catch {
    return {
      success: false as const,
      error: "読み取りの実行に失敗しました。時間をおいて再度お試しください",
    };
  }
}

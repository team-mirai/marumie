"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/server/contexts/shared/infrastructure/prisma";
import { PrismaBalanceSnapshotRepository } from "@/server/contexts/shared/infrastructure/repositories/prisma-balance-snapshot.repository";
import { DeleteBalanceSnapshotUsecase } from "@/server/contexts/shared/application/usecases/delete-balance-snapshot-usecase";
import { requirePoliticalFundWriterOfBalanceSnapshot } from "@/server/contexts/auth/presentation/loaders/require-political-fund-writer";

export async function deleteBalanceSnapshot(id: string) {
  await requirePoliticalFundWriterOfBalanceSnapshot(id);

  try {
    if (!id.trim()) {
      throw new Error("残高スナップショットIDは必須です");
    }

    const repository = new PrismaBalanceSnapshotRepository(prisma);
    const usecase = new DeleteBalanceSnapshotUsecase(repository);

    await usecase.execute(id);

    revalidatePath("/balance-snapshots");
    return { success: true as const };
  } catch (error) {
    console.error("Error deleting balance snapshot:", error);
    // why: Next.js は本番でサーバーアクションが投げた例外のメッセージを伏せるので、失敗を画面に出すには結果で返す
    return { success: false as const, error: "残高スナップショットの削除に失敗しました" };
  }
}

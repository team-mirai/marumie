"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/server/contexts/shared/infrastructure/prisma";
import { PrismaBalanceSnapshotRepository } from "@/server/contexts/shared/infrastructure/repositories/prisma-balance-snapshot.repository";
import { CreateBalanceSnapshotUsecase } from "@/server/contexts/shared/application/usecases/create-balance-snapshot-usecase";
import { requirePoliticalFundWriter } from "@/server/contexts/auth/presentation/loaders/require-political-fund-writer";
import { BalanceSnapshotInputError } from "@/server/contexts/shared/domain/errors/balance-snapshot-input-error";

export interface CreateBalanceSnapshotData {
  politicalOrganizationId: string;
  snapshotDate: string;
  balance: number;
}

export async function createBalanceSnapshot(data: CreateBalanceSnapshotData) {
  await requirePoliticalFundWriter(data.politicalOrganizationId);

  try {
    const { politicalOrganizationId, snapshotDate, balance } = data;

    if (!politicalOrganizationId.trim()) {
      throw new BalanceSnapshotInputError("政治団体IDは必須です");
    }

    if (!snapshotDate.trim()) {
      throw new BalanceSnapshotInputError("スナップショット日は必須です");
    }

    if (balance === undefined || balance === null) {
      throw new BalanceSnapshotInputError("残高は必須です");
    }

    const repository = new PrismaBalanceSnapshotRepository(prisma);
    const usecase = new CreateBalanceSnapshotUsecase(repository);

    await usecase.execute({
      political_organization_id: politicalOrganizationId,
      snapshot_date: new Date(snapshotDate),
      balance,
    });

    revalidatePath("/balance-snapshots");
    return { success: true as const };
  } catch (error) {
    console.error("Error creating balance snapshot:", error);
    // why: Next.js は本番でサーバーアクションが投げた例外のメッセージを伏せるので、失敗の理由を画面に出すには結果で返す
    return {
      success: false as const,
      error:
        error instanceof BalanceSnapshotInputError
          ? error.message
          : "残高スナップショットの登録に失敗しました",
    };
  }
}

"use server";
import "server-only";
import { revalidatePath } from "next/cache";
import { requireResearchFundWriter } from "@/server/contexts/auth/presentation/loaders/require-research-fund-writer";
import { DeletePayeeUsecase } from "@/server/contexts/research-fund/application/usecases/delete-payee-usecase";
import { DeletePayeeAliasUsecase } from "@/server/contexts/research-fund/application/usecases/delete-payee-alias-usecase";
import { MergePayeesUsecase } from "@/server/contexts/research-fund/application/usecases/merge-payees-usecase";
import { SavePayeeUsecase } from "@/server/contexts/research-fund/application/usecases/save-payee-usecase";
import {
  PayeeError,
  type PayeeFormInput,
} from "@/server/contexts/research-fund/domain/models/payee";
import { PrismaPayeeRepository } from "@/server/contexts/research-fund/infrastructure/repositories/prisma-payee.repository";
import { requireJournalTarget } from "@/server/contexts/research-fund/presentation/loaders/load-journal-review";
import { prisma } from "@/server/contexts/shared/infrastructure/prisma";

export async function savePayee(
  politicianId: string,
  bookId: string,
  id: string | null,
  input: PayeeFormInput,
) {
  await requireResearchFundWriter(politicianId);
  const target = await requireJournalTarget(politicianId, bookId);
  if (!target) return { success: false as const, error: "現在の対象帳簿を選択し直してください" };
  try {
    const payee = await new SavePayeeUsecase(new PrismaPayeeRepository(prisma)).execute(
      target.politicianId,
      id,
      input,
    );
    revalidatePath("/(auth)", "layout");
    return { success: true as const, payee };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof PayeeError ? error.message : "支払先の保存に失敗しました",
    };
  }
}

export async function deletePayeeAlias(
  politicianId: string,
  bookId: string,
  payeeId: string,
  aliasId: string,
) {
  await requireResearchFundWriter(politicianId);
  const target = await requireJournalTarget(politicianId, bookId);
  if (!target) return { success: false as const, error: "現在の対象帳簿を選択し直してください" };
  try {
    await new DeletePayeeAliasUsecase(new PrismaPayeeRepository(prisma)).execute(
      target.politicianId,
      payeeId,
      aliasId,
    );
    revalidatePath("/(auth)", "layout");
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof PayeeError ? error.message : "表記の削除に失敗しました",
    };
  }
}

export async function deletePayee(politicianId: string, bookId: string, payeeId: string) {
  await requireResearchFundWriter(politicianId);
  const target = await requireJournalTarget(politicianId, bookId);
  if (!target) return { success: false as const, error: "現在の対象帳簿を選択し直してください" };
  try {
    const { unlinkedCount } = await new DeletePayeeUsecase(
      new PrismaPayeeRepository(prisma),
    ).execute(target.politicianId, payeeId);
    revalidatePath("/(auth)", "layout");
    return { success: true as const, unlinkedCount };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof PayeeError ? error.message : "支払先の削除に失敗しました",
    };
  }
}

export async function mergePayees(
  politicianId: string,
  bookId: string,
  targetId: string,
  sourceId: string,
) {
  await requireResearchFundWriter(politicianId);
  const target = await requireJournalTarget(politicianId, bookId);
  if (!target) return { success: false as const, error: "現在の対象帳簿を選択し直してください" };
  try {
    const { movedEntryCount } = await new MergePayeesUsecase(
      new PrismaPayeeRepository(prisma),
    ).execute(target.politicianId, targetId, sourceId);
    revalidatePath("/(auth)", "layout");
    return { success: true as const, movedEntryCount };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof PayeeError ? error.message : "支払先の統合に失敗しました",
    };
  }
}

"use server";
import "server-only";
import { revalidatePath } from "next/cache";
import { requireResearchFundWriter } from "@/server/contexts/auth/presentation/loaders/require-research-fund-writer";
import { requireJournalTarget } from "@/server/contexts/research-fund/presentation/loaders/load-journal-review";
import {
  buildConfirmDocumentMaskingUsecase,
  buildRequestDocumentMaskingRevisionUsecase,
  buildRefreshPublicReceiptsUsecase,
  buildRequestDocumentMaskingUsecase,
  buildUnconfirmDocumentMaskingUsecase,
  notifyDocumentMasking,
} from "@/server/contexts/research-fund/presentation/loaders/load-document-masking";

export async function requestDocumentMasking(
  politicianId: string,
  bookId: string,
  documentId: string,
  instruction: string | null = null,
) {
  await requireResearchFundWriter(politicianId);
  if (!(await requireJournalTarget(politicianId, bookId)))
    return { success: false as const, error: "現在の対象帳簿を選択し直してください" };
  try {
    const result = await buildRequestDocumentMaskingUsecase().execute({
      bookId,
      documentId,
      instruction,
    });
    if (result.status === "invalid")
      return { success: false as const, error: result.errors[0].message };
    await notifyDocumentMasking();
    const cacheWarning = await buildRefreshPublicReceiptsUsecase().execute({
      bookId,
      documentId,
    });
    revalidatePath("/(auth)", "layout");
    return { success: true as const, cacheWarning };
  } catch {
    return {
      success: false as const,
      error: "公開領収書の作成を受け付けられませんでした。時間をおいて再度お試しください",
    };
  }
}

export async function requestDocumentMaskingRevision(
  politicianId: string,
  bookId: string,
  documentId: string,
  imageVersion: string,
  instruction: string,
) {
  await requireResearchFundWriter(politicianId);
  if (!(await requireJournalTarget(politicianId, bookId)))
    return { success: false as const, error: "現在の対象帳簿を選択し直してください" };
  try {
    const result = await buildRequestDocumentMaskingRevisionUsecase().execute({
      bookId,
      documentId,
      imageVersion,
      instruction,
    });
    if (result.status === "invalid")
      return { success: false as const, error: result.errors[0].message };
    await notifyDocumentMasking();
    const cacheWarning = await buildRefreshPublicReceiptsUsecase().execute({
      bookId,
      documentId,
    });
    revalidatePath("/(auth)", "layout");
    return { success: true as const, cacheWarning };
  } catch {
    return {
      success: false as const,
      error: "マスク箇所の修正を受け付けられませんでした。時間をおいて再度お試しください",
    };
  }
}

export async function confirmDocumentMasking(
  politicianId: string,
  bookId: string,
  documentId: string,
  imageVersion: string,
) {
  const user = await requireResearchFundWriter(politicianId);
  if (!(await requireJournalTarget(politicianId, bookId)))
    return { success: false as const, error: "現在の対象帳簿を選択し直してください" };
  try {
    const result = await buildConfirmDocumentMaskingUsecase().execute({
      bookId,
      documentId,
      imageVersion,
      userId: user.id,
    });
    if (result.status === "invalid")
      return { success: false as const, error: result.errors[0].message };
    const cacheWarning = await buildRefreshPublicReceiptsUsecase().execute({
      bookId,
      documentId,
    });
    revalidatePath("/(auth)", "layout");
    return { success: true as const, cacheWarning };
  } catch {
    return {
      success: false as const,
      error: "確認済みにできませんでした。時間をおいて再度お試しください",
    };
  }
}

export async function unconfirmDocumentMasking(
  politicianId: string,
  bookId: string,
  documentId: string,
) {
  await requireResearchFundWriter(politicianId);
  if (!(await requireJournalTarget(politicianId, bookId)))
    return { success: false as const, error: "現在の対象帳簿を選択し直してください" };
  try {
    const result = await buildUnconfirmDocumentMaskingUsecase().execute({ bookId, documentId });
    if (result.status === "invalid")
      return { success: false as const, error: result.errors[0].message };
    const cacheWarning = await buildRefreshPublicReceiptsUsecase().execute({
      bookId,
      documentId,
    });
    revalidatePath("/(auth)", "layout");
    return { success: true as const, cacheWarning };
  } catch {
    return {
      success: false as const,
      error: "未確認に戻せませんでした。時間をおいて再度お試しください",
    };
  }
}

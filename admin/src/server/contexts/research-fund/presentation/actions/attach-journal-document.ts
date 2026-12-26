"use server";
import "server-only";
import { revalidatePath } from "next/cache";
import { requireResearchFundWriter } from "@/server/contexts/auth/presentation/loaders/require-research-fund-writer";
import { AttachJournalDocumentUsecase } from "@/server/contexts/research-fund/application/usecases/attach-journal-document-usecase";
import type { DocumentUpload } from "@/server/contexts/research-fund/domain/models/document-upload";
import { JournalReviewError } from "@/server/contexts/research-fund/domain/models/journal-review";
import { PrismaJournalReviewRepository } from "@/server/contexts/research-fund/infrastructure/repositories/prisma-journal-review.repository";
import { buildDocumentStorage } from "@/server/contexts/research-fund/infrastructure/storage/build-document-storage";
import { notifyDocumentMasking } from "@/server/contexts/research-fund/presentation/loaders/load-document-masking";
import { requireJournalTarget } from "@/server/contexts/research-fund/presentation/loaders/load-journal-review";
import { prisma } from "@/server/contexts/shared/infrastructure/prisma";

export async function attachJournalDocument(
  politicianId: string,
  bookId: string,
  id: string,
  updatedAt: string,
  upload: DocumentUpload,
) {
  const user = await requireResearchFundWriter(politicianId);
  if (!(await requireJournalTarget(politicianId, bookId)))
    return { success: false as const, error: "現在の対象帳簿を選択し直してください" };
  if (!upload?.uploadKey) return { success: false as const, error: "領収書を選んでください" };
  try {
    await new AttachJournalDocumentUsecase(
      new PrismaJournalReviewRepository(prisma),
      buildDocumentStorage(),
    ).execute(
      bookId,
      id,
      updatedAt,
      { uploadKey: String(upload.uploadKey), originalFilename: String(upload.originalFilename) },
      { politicianId, userId: user.id },
    );
    await notifyDocumentMasking();
    revalidatePath("/(auth)", "layout");
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof JournalReviewError
          ? error.message
          : "領収書の紐づけに失敗しました。時間をおいて再度お試しください",
    };
  }
}

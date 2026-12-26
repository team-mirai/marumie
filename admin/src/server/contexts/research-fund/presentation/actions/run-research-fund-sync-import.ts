"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/server/contexts/auth/presentation/loaders/require-role";
import { ImportResearchFundSyncUsecase } from "@/server/contexts/research-fund/application/usecases/import-research-fund-sync-usecase";
import type { ResearchFundSyncImportResult } from "@/server/contexts/research-fund/domain/models/research-fund-sync-import";
import { PrismaResearchFundSyncImportRepository } from "@/server/contexts/research-fund/infrastructure/repositories/prisma-research-fund-sync-import.repository";
import { toSyncImportErrorMessage } from "@/server/contexts/shared/presentation/actions/sync-import-error-message";
import { prisma } from "@/server/contexts/shared/infrastructure/prisma";
import { WebappCacheInvalidator } from "@/server/contexts/shared/infrastructure/services/webapp-cache-invalidator";
import { buildSyncImportFileStorage } from "@/server/contexts/shared/infrastructure/storage/build-sync-import-file-storage";
import { readSyncImportEnvironment } from "@/server/contexts/shared/presentation/loaders/read-sync-import-environment";

export type RunResearchFundSyncImportResponse =
  { ok: true; result: ResearchFundSyncImportResult } | { ok: false; error: string };

export async function runResearchFundSyncImport(data: {
  storageKey: string;
  confirmation: string;
}): Promise<RunResearchFundSyncImportResponse> {
  await requireRole("admin");

  try {
    const usecase = new ImportResearchFundSyncUsecase(
      new PrismaResearchFundSyncImportRepository(prisma),
      new WebappCacheInvalidator(),
      buildSyncImportFileStorage(),
    );

    const result = await usecase.execute({
      storageKey: data.storageKey,
      confirmation: data.confirmation,
      environment: readSyncImportEnvironment(),
    });

    try {
      revalidatePath("/(auth)", "layout");
    } catch (error) {
      console.error("Run research fund sync import revalidation error:", error);
    }

    return { ok: true, result };
  } catch (error) {
    return {
      ok: false,
      error: toSyncImportErrorMessage(error, "Run research fund sync import error"),
    };
  }
}

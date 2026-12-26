"use server";

import { updateTag } from "next/cache";
import { requireRole } from "@/server/contexts/auth/presentation/loaders/require-role";
import { ImportOrganizationSyncUsecase } from "@/server/contexts/data-import/application/usecases/import-organization-sync-usecase";
import type { OrganizationSyncImportResult } from "@/server/contexts/data-import/domain/models/organization-sync-import";
import { prisma } from "@/server/contexts/shared/infrastructure/prisma";
import { PrismaOrganizationSyncImportRepository } from "@/server/contexts/data-import/infrastructure/repositories/prisma-organization-sync-import.repository";
import { buildSyncImportFileStorage } from "@/server/contexts/shared/infrastructure/storage/build-sync-import-file-storage";
import { WebappCacheInvalidator } from "@/server/contexts/shared/infrastructure/services/webapp-cache-invalidator";
import { toOrganizationSyncImportErrorMessage } from "@/server/contexts/data-import/presentation/actions/sync-import-error-message";
import { readSyncImportEnvironment } from "@/server/contexts/shared/presentation/loaders/read-sync-import-environment";

export type RunSyncImportResponse =
  { ok: true; result: OrganizationSyncImportResult } | { ok: false; error: string };

export async function runSyncImport(data: {
  storageKey: string;
  confirmationSlug: string;
}): Promise<RunSyncImportResponse> {
  await requireRole("admin");

  try {
    const usecase = new ImportOrganizationSyncUsecase(
      new PrismaOrganizationSyncImportRepository(prisma),
      new WebappCacheInvalidator(),
      buildSyncImportFileStorage(),
    );

    const result = await usecase.execute({
      storageKey: data.storageKey,
      confirmationSlug: data.confirmationSlug,
      environment: readSyncImportEnvironment(),
    });

    try {
      updateTag("transactions-data");
      updateTag("transactions-for-csv");
    } catch (error) {
      console.error("Run sync import cache invalidation error:", error);
    }

    return { ok: true, result };
  } catch (error) {
    return {
      ok: false,
      error: toOrganizationSyncImportErrorMessage(error, "Run sync import error"),
    };
  }
}

import "server-only";

import { SyncImportOrganizationNotFoundError } from "@/server/contexts/data-import/domain/models/organization-sync-import";
import { toSyncImportErrorMessage } from "@/server/contexts/shared/presentation/actions/sync-import-error-message";

export function toOrganizationSyncImportErrorMessage(error: unknown, context: string): string {
  if (error instanceof SyncImportOrganizationNotFoundError) return error.message;
  return toSyncImportErrorMessage(error, context);
}

import "server-only";
import {
  asOrganizationTarget,
  type OrganizationTarget,
} from "@/server/contexts/shared/domain/models/admin-target";
import { loadAdminTargets } from "@/server/contexts/shared/presentation/loaders/load-admin-targets";

export async function loadCurrentOrganizationTarget(): Promise<OrganizationTarget | null> {
  const { currentTarget } = await loadAdminTargets();
  return asOrganizationTarget(currentTarget);
}

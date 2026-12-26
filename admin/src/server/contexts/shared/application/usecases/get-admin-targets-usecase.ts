import "server-only";
import type { UserRole } from "@/server/contexts/auth/domain/models/user-role";
import {
  defaultTargetFor,
  isTargetAvailableFor,
  withSavedOrganizationYear,
} from "@/server/contexts/shared/domain/models/admin-target";
import type { IAdminTargetRepository } from "@/server/contexts/shared/domain/repositories/admin-target-repository.interface";

export class GetAdminTargetsUsecase {
  constructor(private repository: IAdminTargetRepository) {}
  async execute(
    key: string | undefined,
    currentYear: number,
    roles: readonly UserRole[],
    assignedPoliticianIds: readonly string[] = [],
  ) {
    const available = (await this.repository.list(currentYear)).filter((target) =>
      isTargetAvailableFor(target, roles),
    );
    const targets = withSavedOrganizationYear(available, key);
    if (key === undefined)
      return { targets, currentTarget: defaultTargetFor(targets, assignedPoliticianIds) };
    return { targets, currentTarget: targets.find((target) => target.key === key) ?? null };
  }
}

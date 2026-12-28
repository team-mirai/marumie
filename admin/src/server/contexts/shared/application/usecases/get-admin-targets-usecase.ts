import "server-only";
import { type UserRole, UserRoleModel } from "@/server/contexts/auth/domain/models/user-role";
import {
  defaultTargetFor,
  isTargetAvailableFor,
  withSavedOrganizationYear,
} from "@/server/contexts/shared/domain/models/admin-target";
import {
  type AdminTargetAssignments,
  buildAdminTargetChoices,
  findChoiceOf,
  groupAdminTargetChoices,
} from "@/server/contexts/shared/domain/models/admin-target-choice";
import type { IAdminTargetRepository } from "@/server/contexts/shared/domain/repositories/admin-target-repository.interface";

export class GetAdminTargetsUsecase {
  constructor(private repository: IAdminTargetRepository) {}
  async execute(
    key: string | undefined,
    currentYear: number,
    roles: readonly UserRole[],
    assignments: AdminTargetAssignments = { politicianIds: [], politicalOrganizationIds: [] },
  ) {
    const [allTargets, politiciansWithoutBook] = await Promise.all([
      this.repository.list(currentYear),
      UserRoleModel.canUse(roles, ["research_fund"])
        ? this.repository.listPoliticiansWithoutBook()
        : [],
    ]);
    const available = allTargets.filter((target) => isTargetAvailableFor(target, roles));
    const targets = withSavedOrganizationYear(available, key);
    const currentTarget =
      key === undefined
        ? defaultTargetFor(targets, assignments.politicianIds)
        : (targets.find((target) => target.key === key) ?? null);
    const choices = buildAdminTargetChoices({
      targets,
      politiciansWithoutBook,
      currentYear: currentTarget?.year ?? null,
      roles,
      assignments,
    });
    return {
      targets,
      currentTarget,
      choices,
      choiceGroups: groupAdminTargetChoices(choices, roles),
      currentChoice: findChoiceOf(choices, currentTarget),
    };
  }
}

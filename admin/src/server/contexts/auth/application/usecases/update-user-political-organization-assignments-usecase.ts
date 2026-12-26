import "server-only";

import type { AuthProvider } from "@/server/contexts/auth/domain/providers/auth-provider.interface";
import type { UserRepository } from "@/server/contexts/shared/domain/repositories/user-repository.interface";
import { AuthError } from "@/server/contexts/auth/domain/errors/auth-error";
import { PoliticalOrganizationAssignmentModel } from "@/server/contexts/auth/domain/models/political-organization-assignment";
import { UserRoleModel } from "@/server/contexts/auth/domain/models/user-role";

export class UpdateUserPoliticalOrganizationAssignmentsUsecase {
  constructor(
    private readonly authProvider: AuthProvider,
    private readonly userRepository: UserRepository,
  ) {}

  async execute(userId: string, politicalOrganizationIds: readonly string[]): Promise<string[]> {
    const authUser = await this.authProvider.getUser();
    if (!authUser) {
      throw new AuthError("AUTH_FAILED", "ログインが必要です");
    }

    const currentUser = await this.userRepository.findByAuthId(authUser.id);

    if (!UserRoleModel.isAdmin(currentUser?.roles ?? [])) {
      throw new AuthError("INSUFFICIENT_PERMISSION", "この操作には管理者権限が必要です");
    }

    let normalizedIds: string[];
    try {
      normalizedIds = PoliticalOrganizationAssignmentModel.normalize(politicalOrganizationIds);
    } catch (e) {
      throw AuthError.rejected("INVALID_ASSIGNMENT", e instanceof Error ? e.message : String(e));
    }

    try {
      const user = await this.userRepository.findById(userId);
      if (!user) {
        throw new AuthError("USER_NOT_FOUND", "User not found");
      }

      return await this.userRepository.replaceAssignedPoliticalOrganizations(
        user.id,
        normalizedIds,
      );
    } catch (e) {
      console.error("Update user political organization assignments failed for %s:", userId, e);
      throw e;
    }
  }
}

import "server-only";

import type { AuthProvider } from "@/server/contexts/auth/domain/providers/auth-provider.interface";
import type {
  UserRepository,
  User,
} from "@/server/contexts/shared/domain/repositories/user-repository.interface";
import { AuthError } from "@/server/contexts/auth/domain/errors/auth-error";
import { UserRoleModel } from "@/server/contexts/auth/domain/models/user-role";

export class UpdateUserRolesUsecase {
  constructor(
    private readonly authProvider: AuthProvider,
    private readonly userRepository: UserRepository,
  ) {}

  async execute(userId: string, roles: readonly string[]): Promise<User> {
    const authUser = await this.authProvider.getUser();
    if (!authUser) {
      throw new AuthError("AUTH_FAILED", "ログインが必要です");
    }

    const currentUser = await this.userRepository.findByAuthId(authUser.id);

    if (!UserRoleModel.isAdmin(currentUser?.roles ?? [])) {
      throw new AuthError("INSUFFICIENT_PERMISSION", "この操作には管理者権限が必要です");
    }

    let normalizedRoles: ReturnType<typeof UserRoleModel.normalize>;
    try {
      normalizedRoles = UserRoleModel.normalize(roles);
    } catch (e) {
      throw AuthError.rejected("INVALID_ROLE", e instanceof Error ? e.message : String(e));
    }

    try {
      const user = await this.userRepository.findById(userId);
      if (!user) {
        throw new AuthError("USER_NOT_FOUND", "User not found");
      }

      return await this.userRepository.updateRoles(user.authId, normalizedRoles);
    } catch (e) {
      console.error(`Update user roles failed for ${userId}:`, e);
      if (e instanceof AuthError) {
        throw e;
      }
      throw new AuthError("AUTH_FAILED", `Failed to update user roles: ${String(e)}`, e);
    }
  }
}

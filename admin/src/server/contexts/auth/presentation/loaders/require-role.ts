import "server-only";

import { AuthError } from "@/server/contexts/auth/domain/errors/auth-error";
import type { AuthUser } from "@/server/contexts/auth/domain/models/auth-user";
import { type UserRole, UserRoleModel } from "@/server/contexts/auth/domain/models/user-role";
import { getCurrentUser } from "@/server/contexts/auth/presentation/loaders/load-current-user";

export type AllowedRoles = readonly [UserRole, ...UserRole[]];

// why: Next.js のサーバーアクションは ID さえ分かればどの画面からでも呼べ、proxy はロールを見ないので、各アクションの先頭で呼ぶ
export async function requireRole(...allowed: AllowedRoles): Promise<AuthUser> {
  const user = await getCurrentUser();

  if (!user) {
    throw new AuthError("UNAUTHORIZED", "認証が必要です");
  }

  if (!UserRoleModel.canUse(user.roles, allowed)) {
    throw new AuthError("INSUFFICIENT_PERMISSION", "この機能を使う権限がありません");
  }

  return user;
}

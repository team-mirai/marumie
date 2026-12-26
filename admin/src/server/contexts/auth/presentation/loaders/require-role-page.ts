import "server-only";

import { redirect } from "next/navigation";
import type { AuthUser } from "@/server/contexts/auth/domain/models/auth-user";
import { UserRoleModel } from "@/server/contexts/auth/domain/models/user-role";
import { getCurrentUser } from "@/server/contexts/auth/presentation/loaders/load-current-user";
import type { AllowedRoles } from "@/server/contexts/auth/presentation/loaders/require-role";

// why: Next.js のレイアウトはクライアント遷移で再実行されず、ページと並行してレンダリングされるので、ガードは各ページの先頭で呼ぶ
export async function requireRolePage(...allowed: AllowedRoles): Promise<AuthUser> {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  if (!UserRoleModel.canUse(user.roles, allowed)) {
    redirect("/");
  }

  return user;
}

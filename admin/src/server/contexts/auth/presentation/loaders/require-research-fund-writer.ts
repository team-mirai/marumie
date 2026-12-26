import "server-only";

import { cache } from "react";
import { AuthError } from "@/server/contexts/auth/domain/errors/auth-error";
import type { AuthUser } from "@/server/contexts/auth/domain/models/auth-user";
import { UserRoleModel } from "@/server/contexts/auth/domain/models/user-role";
import { getCurrentUser } from "@/server/contexts/auth/presentation/loaders/load-current-user";
import { requireRole } from "@/server/contexts/auth/presentation/loaders/require-role";
import { prisma } from "@/server/contexts/shared/infrastructure/prisma";
import { PrismaUserRepository } from "@/server/contexts/shared/infrastructure/repositories/prisma-user.repository";

const loadAssignedPoliticianIds = cache(
  async (userId: string): Promise<string[]> =>
    new PrismaUserRepository(prisma).findAssignedPoliticianIds(userId),
);

export async function requireResearchFundWriter(politicianId: string): Promise<AuthUser> {
  const user = await requireRole("research_fund");

  const assignedPoliticianIds = UserRoleModel.isAdmin(user.roles)
    ? []
    : await loadAssignedPoliticianIds(user.id);
  if (!UserRoleModel.canWriteResearchFund(user.roles, assignedPoliticianIds, politicianId)) {
    throw new AuthError("INSUFFICIENT_PERMISSION", "担当外の議員室のため閲覧のみです");
  }

  return user;
}

export async function loadResearchFundWritePermission(): Promise<
  (politicianId: string) => boolean
> {
  const user = await getCurrentUser();
  if (!user) return () => false;

  const assignedPoliticianIds = UserRoleModel.isAdmin(user.roles)
    ? []
    : await loadAssignedPoliticianIds(user.id);
  return (politicianId) =>
    UserRoleModel.canWriteResearchFund(user.roles, assignedPoliticianIds, politicianId);
}

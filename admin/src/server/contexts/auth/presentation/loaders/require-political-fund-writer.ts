import "server-only";

import { cache } from "react";
import { AuthError } from "@/server/contexts/auth/domain/errors/auth-error";
import type { AuthUser } from "@/server/contexts/auth/domain/models/auth-user";
import { UserRoleModel } from "@/server/contexts/auth/domain/models/user-role";
import { getCurrentUser } from "@/server/contexts/auth/presentation/loaders/load-current-user";
import { requireRole } from "@/server/contexts/auth/presentation/loaders/require-role";
import { prisma } from "@/server/contexts/shared/infrastructure/prisma";
import { PrismaPoliticalFundRecordOwnerRepository } from "@/server/contexts/shared/infrastructure/repositories/prisma-political-fund-record-owner.repository";
import { PrismaUserRepository } from "@/server/contexts/shared/infrastructure/repositories/prisma-user.repository";

const loadAssignedPoliticalOrganizationIds = cache(
  async (userId: string): Promise<string[]> =>
    new PrismaUserRepository(prisma).findAssignedPoliticalOrganizationIds(userId),
);

export async function requirePoliticalFundWriter(organizationId: string): Promise<AuthUser> {
  return await requireWriterOf(async () => [organizationId]);
}

export async function requirePoliticalFundWriterOfTransactions(
  transactionIds: readonly string[],
): Promise<AuthUser> {
  return await requireWriterOf(async (owners) =>
    owners.findOrganizationIdsByTransactionIds(transactionIds.map(parseRecordId)),
  );
}

export async function requirePoliticalFundWriterOfBalanceSnapshot(
  balanceSnapshotId: string,
): Promise<AuthUser> {
  return await requireWriterOf(async (owners) =>
    toList(await owners.findOrganizationIdByBalanceSnapshotId(parseRecordId(balanceSnapshotId))),
  );
}

export async function requirePoliticalFundWriterOfReportProfile(
  reportProfileId: string,
): Promise<AuthUser> {
  return await requireWriterOf(async (owners) =>
    toList(await owners.findOrganizationIdByReportProfileId(parseRecordId(reportProfileId))),
  );
}

export async function loadPoliticalFundWritePermission(): Promise<
  (organizationId: string) => boolean
> {
  const user = await getCurrentUser();
  if (!user) return () => false;

  const assignedIds = await loadAssignedIdsOf(user);
  return (organizationId) =>
    UserRoleModel.canWritePoliticalFund(user.roles, assignedIds, [organizationId]);
}

async function requireWriterOf(
  findOrganizationIds: (owners: PrismaPoliticalFundRecordOwnerRepository) => Promise<string[]>,
): Promise<AuthUser> {
  const user = await requireRole("political_fund");
  if (UserRoleModel.isAdmin(user.roles)) return user;

  const [assignedIds, organizationIds] = await Promise.all([
    loadAssignedIdsOf(user),
    findOrganizationIds(new PrismaPoliticalFundRecordOwnerRepository(prisma)),
  ]);
  if (!UserRoleModel.canWritePoliticalFund(user.roles, assignedIds, organizationIds)) {
    throw new AuthError("INSUFFICIENT_PERMISSION", "担当外の政治団体のため閲覧のみです");
  }
  return user;
}

async function loadAssignedIdsOf(user: AuthUser): Promise<string[]> {
  return UserRoleModel.isAdmin(user.roles)
    ? []
    : await loadAssignedPoliticalOrganizationIds(user.id);
}

function parseRecordId(id: string): bigint {
  if (!/^\d+$/.test(id)) {
    throw new AuthError("INSUFFICIENT_PERMISSION", "対象の ID が不正です");
  }
  return BigInt(id);
}

function toList(organizationId: string | null): string[] {
  return organizationId === null ? [] : [organizationId];
}

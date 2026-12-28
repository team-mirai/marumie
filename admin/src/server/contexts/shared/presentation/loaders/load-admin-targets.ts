import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { requireRole } from "@/server/contexts/auth/presentation/loaders/require-role";
import { GetAdminTargetsUsecase } from "@/server/contexts/shared/application/usecases/get-admin-targets-usecase";
import { PrismaAdminTargetRepository } from "@/server/contexts/shared/infrastructure/repositories/prisma-admin-target.repository";
import { PrismaUserRepository } from "@/server/contexts/shared/infrastructure/repositories/prisma-user.repository";
import { prisma } from "@/server/contexts/shared/infrastructure/prisma";
import { currentYearInJst } from "@/shared/date/jst";

export const loadAdminTargets = cache(async () => {
  const user = await requireRole("political_fund", "research_fund");
  const cookieName = `admin-target-${user.id}`;
  const users = new PrismaUserRepository(prisma);
  const [key, politicianIds, politicalOrganizationIds] = await Promise.all([
    cookies().then((store) => store.get(cookieName)?.value),
    users.findAssignedPoliticianIds(user.id),
    users.findAssignedPoliticalOrganizationIds(user.id),
  ]);
  const data = await new GetAdminTargetsUsecase(new PrismaAdminTargetRepository(prisma)).execute(
    key,
    currentYearInJst(),
    user.roles,
    { politicianIds, politicalOrganizationIds },
  );
  return { ...data, cookieName };
});

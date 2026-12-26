"use server";

import { revalidatePath } from "next/cache";
import { UpdateUserAssignmentsUsecase } from "@/server/contexts/auth/application/usecases/update-user-assignments-usecase";
import { SupabaseAuthProvider } from "@/server/contexts/auth/infrastructure/supabase/supabase-auth-provider";
import { prisma } from "@/server/contexts/shared/infrastructure/prisma";
import { PrismaUserRepository } from "@/server/contexts/shared/infrastructure/repositories/prisma-user.repository";
import { AuthError } from "@/server/contexts/auth/domain/errors/auth-error";
import { requireRole } from "@/server/contexts/auth/presentation/loaders/require-role";

export async function updateUserAssignments(
  userId: string,
  politicianIds: string[],
): Promise<{ ok: true; assignedPoliticianIds: string[] } | { ok: false; error: string }> {
  await requireRole("admin");

  const authProvider = new SupabaseAuthProvider();
  const userRepository = new PrismaUserRepository(prisma);
  const usecase = new UpdateUserAssignmentsUsecase(authProvider, userRepository);

  try {
    const assignedPoliticianIds = await usecase.execute(userId, politicianIds);
    revalidatePath("/(auth)", "layout");
    return { ok: true, assignedPoliticianIds };
  } catch (e) {
    if (e instanceof AuthError) {
      return { ok: false, error: e.userMessage };
    }
    return { ok: false, error: "担当の更新に失敗しました" };
  }
}

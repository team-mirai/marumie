"use server";

import { ResetPasswordUsecase } from "@/server/contexts/auth/application/usecases/reset-password-usecase";
import { SupabaseAuthProvider } from "@/server/contexts/auth/infrastructure/supabase/supabase-auth-provider";
import { AuthError } from "@/server/contexts/auth/domain/errors/auth-error";

export async function resetPassword(
  password: string,
): Promise<{ ok: boolean; error?: string; redirectTo?: string }> {
  const authProvider = new SupabaseAuthProvider();
  const usecase = new ResetPasswordUsecase(authProvider);

  try {
    await usecase.execute(password);
    await authProvider.signOut();
    return { ok: true, redirectTo: "/login" };
  } catch (e) {
    if (e instanceof AuthError) {
      return { ok: false, error: e.userMessage };
    }
    return { ok: false, error: "パスワードの設定に失敗しました" };
  }
}

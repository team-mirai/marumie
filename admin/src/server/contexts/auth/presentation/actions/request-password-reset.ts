"use server";

import { redirect } from "next/navigation";
import { RequestPasswordResetUsecase } from "@/server/contexts/auth/application/usecases/request-password-reset-usecase";
import { SupabaseAuthProvider } from "@/server/contexts/auth/infrastructure/supabase/supabase-auth-provider";

export async function requestPasswordReset(formData: FormData): Promise<void> {
  const email = formData.get("email") as string;

  const authProvider = new SupabaseAuthProvider();
  const usecase = new RequestPasswordResetUsecase(authProvider);

  try {
    await usecase.execute(email);
  } catch (e) {
    console.error("Request password reset error:", e);
  }

  // why: ここで signOut() すると Supabase の PKCE の code_verifier Cookie も消え、リセットのリンクが使えなくなる
  redirect("/forgot-password?sent=true");
}

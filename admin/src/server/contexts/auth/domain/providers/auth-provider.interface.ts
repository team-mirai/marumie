import "server-only";

import type { AuthSession } from "@/server/contexts/auth/domain/models/auth-session";
import type { SupabaseAuthUser } from "@/server/contexts/auth/domain/models/supabase-auth-user";

export interface AuthProvider {
  signInWithPassword(email: string, password: string): Promise<AuthSession>;

  signOut(): Promise<void>;

  getUser(): Promise<SupabaseAuthUser | null>;

  updateUser(data: { password?: string }): Promise<SupabaseAuthUser>;

  setSession(accessToken: string, refreshToken: string): Promise<AuthSession>;

  exchangeCodeForSession(code: string): Promise<AuthSession>;

  signInWithOAuth(
    provider: "google",
    options: { redirectTo: string; queryParams?: Record<string, string> },
  ): Promise<{ url: string }>;

  resetPasswordForEmail(email: string, redirectTo: string): Promise<void>;
}

import "server-only";

import type { AuthProviderName } from "@/server/contexts/auth/domain/models/auth-provider-config";
import type { SupabaseAuthUser } from "@/server/contexts/auth/domain/models/supabase-auth-user";

export type SignInProvider = AuthProviderName | "invite" | "indeterminate" | null;

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  user: SupabaseAuthUser;
  signInProvider: SignInProvider;
}

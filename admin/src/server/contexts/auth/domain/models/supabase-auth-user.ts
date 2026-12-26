import "server-only";

export interface SupabaseAuthUser {
  id: string;
  email: string | null;
  emailConfirmedAt: string | null;
  lastSignInAt: string | null;
}

import "server-only";

export interface AdminAuthProvider {
  inviteUserByEmail(email: string, redirectTo: string): Promise<{ authId: string }>;
}

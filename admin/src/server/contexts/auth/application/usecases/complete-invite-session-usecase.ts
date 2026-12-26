import "server-only";

import type { AuthProvider } from "@/server/contexts/auth/domain/providers/auth-provider.interface";
import type { UserRepository } from "@/server/contexts/shared/domain/repositories/user-repository.interface";
import type { UserInvitationRepository } from "@/server/contexts/auth/domain/repositories/user-invitation-repository.interface";
import { AuthError } from "@/server/contexts/auth/domain/errors/auth-error";
import { UserInvitationModel } from "@/server/contexts/auth/domain/models/user-invitation";

export class CompleteInviteSessionUsecase {
  constructor(
    private readonly authProvider: AuthProvider,
    private readonly userRepository: UserRepository,
    private readonly invitationRepository: UserInvitationRepository,
  ) {}

  async execute(accessToken: string, refreshToken: string): Promise<void> {
    if (!accessToken || !refreshToken) {
      throw new AuthError("INVALID_TOKEN", "Access token and refresh token are required");
    }

    try {
      const session = await this.authProvider.setSession(accessToken, refreshToken);

      const authUser = await this.authProvider.getUser();
      if (!authUser) {
        throw new AuthError("AUTH_FAILED", "Failed to get user after setting session");
      }

      const existing = await this.userRepository.findByAuthId(authUser.id);
      if (!existing && authUser.email) {
        // why: このアクションはブラウザから任意のトークンを受け取れるうえ、ここでは許可ドメインを確かめない
        const googleDomainVerified = false;
        if (
          UserInvitationModel.canAcceptOnFirstLogin(session.signInProvider, googleDomainVerified)
        ) {
          await this.invitationRepository.createUserAcceptingInvitation({
            authId: authUser.id,
            email: authUser.email,
          });
        } else {
          await this.userRepository.create({
            authId: authUser.id,
            email: authUser.email,
            roles: [],
          });
        }
      }
    } catch (e) {
      console.error("Complete invite session failed:", e);
      if (e instanceof AuthError) {
        throw e;
      }
      throw new AuthError("INVALID_TOKEN", `Failed to complete invite session: ${String(e)}`, e);
    }
  }
}

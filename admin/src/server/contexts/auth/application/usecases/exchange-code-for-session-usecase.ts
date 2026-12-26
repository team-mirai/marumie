import "server-only";

import type { AuthProvider } from "@/server/contexts/auth/domain/providers/auth-provider.interface";
import type {
  UserRepository,
  User,
} from "@/server/contexts/shared/domain/repositories/user-repository.interface";
import { AllowedEmailDomains } from "@/server/contexts/auth/domain/models/allowed-email-domains";
import { AuthProviderConfig } from "@/server/contexts/auth/domain/models/auth-provider-config";
import { UserInvitationModel } from "@/server/contexts/auth/domain/models/user-invitation";
import type { UserInvitationRepository } from "@/server/contexts/auth/domain/repositories/user-invitation-repository.interface";
import { AuthError } from "@/server/contexts/auth/domain/errors/auth-error";

interface ExchangeCodeResult {
  user: User;
  requiresPasswordSetup: boolean;
}

export class ExchangeCodeForSessionUsecase {
  constructor(
    private readonly authProvider: AuthProvider,
    private readonly userRepository: UserRepository,
    private readonly invitationRepository: UserInvitationRepository,
    private readonly allowedEmailDomains: AllowedEmailDomains,
    private readonly providerConfig: AuthProviderConfig,
  ) {}

  async execute(code: string): Promise<ExchangeCodeResult> {
    try {
      const session = await this.authProvider.exchangeCodeForSession(code);

      if (session.signInProvider === "indeterminate") {
        await this.destroySession();
        throw new AuthError("AUTH_FAILED", "Sign-in provider could not be determined");
      }

      const isGoogleLogin = session.signInProvider === "google";

      if (isGoogleLogin) {
        if (!AuthProviderConfig.isEnabled(this.providerConfig, "google")) {
          await this.destroySession();
          throw new AuthError("PROVIDER_DISABLED", "Google login is disabled");
        }

        if (!AllowedEmailDomains.isAllowed(this.allowedEmailDomains, session.user.email)) {
          await this.destroySession();
          throw new AuthError("DOMAIN_NOT_ALLOWED", "Email domain is not allowed");
        }
      }

      let dbUser = await this.userRepository.findByAuthId(session.user.id);

      const isFirstLoginByEmailLink = !!session.user.emailConfirmedAt && !session.user.lastSignInAt;
      const requiresPasswordSetup = !isGoogleLogin && isFirstLoginByEmailLink;

      if (!dbUser) {
        const email = session.user.email;
        if (!email) {
          await this.destroySession();
          throw new AuthError("AUTH_FAILED", "User email is required");
        }

        const googleDomainVerified = isGoogleLogin;
        dbUser = UserInvitationModel.canAcceptOnFirstLogin(
          session.signInProvider,
          googleDomainVerified,
        )
          ? await this.invitationRepository.createUserAcceptingInvitation({
              authId: session.user.id,
              email,
            })
          : await this.userRepository.create({ authId: session.user.id, email, roles: [] });
      }

      return { user: dbUser, requiresPasswordSetup };
    } catch (e) {
      console.error("Exchange code for session failed:", e);
      if (e instanceof AuthError) {
        throw e;
      }
      throw new AuthError("INVALID_TOKEN", `Failed to exchange code: ${String(e)}`, e);
    }
  }

  private async destroySession(): Promise<void> {
    try {
      await this.authProvider.signOut();
    } catch (e) {
      console.error("Failed to sign out after rejecting login:", e);
    }
  }
}

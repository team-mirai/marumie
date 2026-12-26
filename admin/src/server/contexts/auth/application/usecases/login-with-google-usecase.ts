import "server-only";

import type { AuthProvider } from "@/server/contexts/auth/domain/providers/auth-provider.interface";
import type { AllowedEmailDomains } from "@/server/contexts/auth/domain/models/allowed-email-domains";
import { AuthError } from "@/server/contexts/auth/domain/errors/auth-error";

export class LoginWithGoogleUsecase {
  constructor(private readonly authProvider: AuthProvider) {}

  async execute(redirectTo: string, allowedDomains: AllowedEmailDomains): Promise<{ url: string }> {
    // why: Google の hd パラメータはアカウント選択を絞るだけで強制しないので、ドメインは ExchangeCodeForSessionUsecase で判定する
    const queryParams =
      allowedDomains.domains.length === 1 ? { hd: allowedDomains.domains[0] } : undefined;

    try {
      return await this.authProvider.signInWithOAuth("google", { redirectTo, queryParams });
    } catch (e) {
      if (e instanceof AuthError) {
        throw e;
      }
      console.error("Unexpected Google login error:", e);
      throw new AuthError(
        "AUTH_FAILED",
        `Failed to start Google login: ${e instanceof Error ? e.message : String(e)}`,
        e,
      );
    }
  }
}

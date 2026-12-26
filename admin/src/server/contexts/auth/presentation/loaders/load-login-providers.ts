import "server-only";

import { AuthProviderConfig } from "@/server/contexts/auth/domain/models/auth-provider-config";

interface LoginProviders {
  showPasswordLogin: boolean;
  showGoogleLogin: boolean;
}

export async function loadLoginProviders(): Promise<LoginProviders> {
  const config = AuthProviderConfig.parse(process.env.ADMIN_AUTH_PROVIDERS);

  return {
    showPasswordLogin: AuthProviderConfig.isEnabled(config, "password"),
    showGoogleLogin: AuthProviderConfig.isEnabled(config, "google"),
  };
}

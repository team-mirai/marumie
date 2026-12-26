const AUTH_PROVIDER_NAMES = ["password", "google"] as const;

export type AuthProviderName = (typeof AUTH_PROVIDER_NAMES)[number];

export interface AuthProviderConfig {
  providers: AuthProviderName[];
}

export const AuthProviderConfig = {
  parse(value: string | undefined): AuthProviderConfig {
    const providers = (value ?? "")
      .split(",")
      .map((name) => name.trim().toLowerCase())
      .filter((name): name is AuthProviderName =>
        (AUTH_PROVIDER_NAMES as readonly string[]).includes(name),
      );
    if (providers.length === 0) {
      return { providers: ["password"] };
    }
    return { providers: [...new Set(providers)] };
  },

  isEnabled(config: AuthProviderConfig, provider: AuthProviderName): boolean {
    return config.providers.includes(provider);
  },
};
